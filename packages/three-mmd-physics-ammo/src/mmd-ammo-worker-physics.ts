import type {
  MMD,
  MMDLoaderPluginFactory,
  PhysicsService,
} from '@moeru/three-mmd'
import type { Bone } from 'three'

import type {
  AmmoJointDescriptor,
  AmmoRigidBodyDescriptor,
} from './ammo-simulation-core'
import type { AmmoWorkerTransportOption } from './worker-protocol'
import type { AmmoWorkerClientPort } from './worker-transport'

import { PmxObject as Pmx } from '@moeru/three-mmd'
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  Euler,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'

import { FLOATS_PER_BODY } from './ammo-simulation-core'
import { AmmoWorkerPhysicsClient } from './worker-transport'

export interface MMDAmmoWorkerOptions {
  /** Called once per model; the worker is terminated when the model is disposed. */
  createWorker?: () => Worker
  transport?: AmmoWorkerTransportOption
}

interface WorkerBodyInfo {
  bodyOffset: Matrix4
  bodyOffsetInverse: Matrix4
  bone: Bone | null
  index: number
  localPosition: Vector3
  localQuaternion: Quaternion
  physicsMode: number
  shapeModelTransform: Matrix4
}

const createDefaultWorker = (): Worker =>
  new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })

const createWorkerPort = (worker: Worker): AmmoWorkerClientPort => ({
  addEventListener: (type, listener) => worker.addEventListener(type, listener),
  postMessage: (message, transfer) => {
    if (transfer)
      worker.postMessage(message, transfer)
    else
      worker.postMessage(message)
  },
  terminate: () => worker.terminate(),
})

class AmmoWorkerPhysicsHelper extends Object3D {
  private disposed = false
  private readonly getRenderMatrix: (index: number, target: Matrix4) => Matrix4
  private readonly materials = [
    new MeshBasicMaterial({
      color: new Color(0xFF8888),
      depthTest: false,
      depthWrite: false,
      opacity: 0.25,
      transparent: true,
      wireframe: true,
    }),
    new MeshBasicMaterial({
      color: new Color(0x88FF88),
      depthTest: false,
      depthWrite: false,
      opacity: 0.25,
      transparent: true,
      wireframe: true,
    }),
    new MeshBasicMaterial({
      color: new Color(0x8888FF),
      depthTest: false,
      depthWrite: false,
      opacity: 0.25,
      transparent: true,
      wireframe: true,
    }),
  ] as const

  private readonly temporaryMatrix = new Matrix4()

  public constructor(
    rigidBodies: readonly Pmx.RigidBody[],
    getRenderMatrix: (index: number, target: Matrix4) => Matrix4,
  ) {
    super()
    this.getRenderMatrix = getRenderMatrix

    for (const rigidBody of rigidBodies) {
      const geometry = this.createGeometry(rigidBody)
      this.add(geometry
        ? new Mesh(geometry, this.materials[rigidBody.physicsMode])
        : new Object3D())
    }
  }

  public dispose() {
    if (this.disposed)
      return

    this.disposed = true
    for (const material of this.materials)
      material.dispose()
    for (const child of this.children) {
      if ('isMesh' in child && child.isMesh === true)
        (child as Mesh).geometry.dispose()
    }
  }

  public override updateMatrixWorld(force?: boolean) {
    if (this.visible && !this.disposed) {
      for (let i = 0; i < this.children.length; i++) {
        this.getRenderMatrix(i, this.temporaryMatrix).decompose(
          this.children[i].position,
          this.children[i].quaternion,
          this.children[i].scale,
        )
      }
    }
    super.updateMatrixWorld(force)
  }

  private createGeometry(rigidBody: Pmx.RigidBody) {
    const [x, y, z] = rigidBody.shapeSize
    switch (rigidBody.shapeType) {
      case Pmx.RigidBody.ShapeType.Box:
        return new BoxGeometry(x * 2, y * 2, z * 2)
      case Pmx.RigidBody.ShapeType.Capsule:
        return new CapsuleGeometry(x, y, 8, 16)
      case Pmx.RigidBody.ShapeType.Sphere:
        return new SphereGeometry(x, 16, 8)
      default:
        return null
    }
  }
}

/**
 * Main-thread physics service backed by the Ammo worker. Bone transforms are
 * written into the kinematic buffer, the worker steps Bullet off-thread, and
 * completed dynamic poses are applied back to bones without blocking.
 */
export class AmmoWorkerPhysicsService implements PhysicsService {
  public affectsIK = true

  private readonly bodies: WorkerBodyInfo[] = []
  private readonly bodyStates: Uint8Array
  private readonly client: AmmoWorkerPhysicsClient
  private disposed = false
  private readonly dynamicBodiesInTopologicalOrder: WorkerBodyInfo[] = []
  private gravity = new Vector3(0, -98, 0)
  private hasPose = false
  /** Root the in-flight step was dispatched at; its result is relative to it. */
  private readonly inFlightRootMatrix = new Matrix4()
  private readonly initialTransforms: Float32Array
  /** Inverse of the root that `client.latestDynamic` was simulated at. */
  private readonly inversePoseRootMatrix = new Matrix4()
  private readonly inverseRootMatrix = new Matrix4()
  private readonly lastRootMatrix = new Matrix4()
  private readonly mmd: MMD
  private readonly physicsRootMatrix = new Matrix4()
  private readonly rootDeltaMatrix = new Matrix4()
  private readonly rootDeltaPosition = new Vector3()
  private readonly rootDeltaQuaternion = new Quaternion()
  private readonly rootQuaternion = new Quaternion()
  private readonly temporaryMatrixA = new Matrix4()
  private readonly temporaryMatrixB = new Matrix4()
  private readonly temporaryMatrixC = new Matrix4()
  private readonly temporaryPosition = new Vector3()
  private readonly temporaryPositionB = new Vector3()
  private readonly temporaryQuaternion = new Quaternion()
  private readonly temporaryScale = new Vector3()

  public constructor(mmd: MMD, options: MMDAmmoWorkerOptions = {}) {
    this.mmd = mmd
    const worker = options.createWorker ? options.createWorker() : createDefaultWorker()

    this.buildBodyInfos()
    this.dynamicBodiesInTopologicalOrder.push(...this.buildTopologicallySortedDynamicBodies())
    this.adjustPhysicsModesFromJoints()
    this.bodyStates = new Uint8Array(this.bodies.length).fill(1)
    this.initialTransforms = new Float32Array(this.bodies.length * FLOATS_PER_BODY)

    this.readRootTransform()
    this.lastRootMatrix.copy(this.physicsRootMatrix)
    this.inversePoseRootMatrix.copy(this.physicsRootMatrix).invert()

    const rigidBodies = this.buildDescriptors()
    const joints = this.buildJointDescriptors()

    this.client = new AmmoWorkerPhysicsClient(createWorkerPort(worker), {
      bodyCount: this.bodies.length,
      transport: options.transport,
    })
    this.client.init({
      gravity: [this.gravity.x, this.gravity.y, this.gravity.z],
      joints,
      rigidBodies,
    })
    this.client.latestDynamic.set(this.initialTransforms)
  }

  public commitBodyStates(states: Uint8Array) {
    const count = Math.min(states.length, this.bodyStates.length)
    this.bodyStates.set(states.subarray(0, count))
    this.client.queueCommitBodyStates(this.bodyStates)
  }

  public createHelper<T>(): T {
    return new AmmoWorkerPhysicsHelper(
      this.mmd.pmx.rigidBodies,
      (index, target) => this.getBufferRenderMatrix(index, this.client.latestDynamic, target),
    ) as T
  }

  public dispose() {
    if (this.disposed)
      return

    this.disposed = true
    this.client.dispose()
  }

  /** Maps a buffered body transform into rendered root space. */
  public getBufferRenderMatrix(index: number, buffer: Float32Array, target: Matrix4): Matrix4 {
    this.composeFromBuffer(buffer, index, target)
    return target
      .premultiply(this.inversePoseRootMatrix)
      .premultiply(this.mmd.mesh.matrixWorld)
  }

  public reset() {
    if (this.disposed)
      return

    // Mirror main-thread initialize(): re-seed bodies from the CURRENT
    // bone poses, not the construction-time initial transforms, so an
    // animated pose at reset time is preserved.
    this.readRootTransform()
    this.lastRootMatrix.copy(this.physicsRootMatrix)
    this.mmd.mesh.updateMatrixWorld(true)
    const current = this.fillCurrentBodyTransforms(new Float32Array(this.bodies.length * FLOATS_PER_BODY))
    this.client.latestDynamic.set(current)
    this.inversePoseRootMatrix.copy(this.physicsRootMatrix).invert()
    // Follow the animation until the first result after the reset arrives.
    this.hasPose = false
    this.client.queueReset(current)
  }

  public setGravity(gravity: Vector3) {
    this.gravity.copy(gravity)
    this.client.queueGravity([gravity.x, gravity.y, gravity.z])
  }

  public update(delta: number) {
    if (this.disposed)
      return

    // Poll before dispatching, while `inFlightRootMatrix` still belongs to the finished step.
    const fresh = this.client.pollLatest()
    if (fresh)
      this.inversePoseRootMatrix.copy(this.inFlightRootMatrix).invert()

    this.readRootTransform()

    // Root delta since the previous update, carried by the worker.
    const rootDeltaMatrix = this.rootDeltaMatrix
      .copy(this.physicsRootMatrix)
      .multiply(this.temporaryMatrixA.copy(this.lastRootMatrix).invert())
    this.lastRootMatrix.copy(this.physicsRootMatrix)
    rootDeltaMatrix.decompose(
      this.rootDeltaPosition,
      this.rootDeltaQuaternion,
      this.temporaryScale,
    )
    const hasRootDelta = this.rootDeltaPosition.lengthSq() >= 1e-12
      || Math.abs(this.rootDeltaQuaternion.w) <= 1 - 1e-12

    this.fillKinematicBuffer()
    const dispatched = this.client.stepFrame(
      delta,
      hasRootDelta
        ? {
            position: [this.rootDeltaPosition.x, this.rootDeltaPosition.y, this.rootDeltaPosition.z],
            quaternion: [
              this.rootDeltaQuaternion.x,
              this.rootDeltaQuaternion.y,
              this.rootDeltaQuaternion.z,
              this.rootDeltaQuaternion.w,
            ],
          }
        : undefined,
    )

    if (dispatched)
      this.inFlightRootMatrix.copy(this.physicsRootMatrix)

    if (fresh)
      this.syncBonesFromBuffer(this.client.latestDynamic)
    else if (this.hasPose)
      this.holdPose()
  }

  /** Settles the bodies on the worker; the settled pose arrives with a later update. */
  public warmup(frames: number) {
    this.client.queueWarmup(frames - 1)
    this.update(1 / 60)
  }

  private adjustPhysicsModeFromJoint(bodyA: WorkerBodyInfo, bodyB: WorkerBodyInfo) {
    if (
      bodyA.physicsMode !== Pmx.RigidBody.PhysicsMode.FollowBone
      && bodyB.physicsMode === Pmx.RigidBody.PhysicsMode.PhysicsWithBone
      && bodyB.bone?.parent === bodyA.bone
    ) {
      bodyB.physicsMode = Pmx.RigidBody.PhysicsMode.Physics
    }
    else if (
      bodyB.physicsMode !== Pmx.RigidBody.PhysicsMode.FollowBone
      && bodyA.physicsMode === Pmx.RigidBody.PhysicsMode.PhysicsWithBone
      && bodyA.bone?.parent === bodyB.bone
    ) {
      bodyA.physicsMode = Pmx.RigidBody.PhysicsMode.Physics
    }
  }

  private adjustPhysicsModesFromJoints() {
    for (const joint of this.mmd.pmx.joints) {
      const indexA = joint.rigidbodyIndexA
      const indexB = joint.rigidbodyIndexB
      if (indexA >= 0 && indexA < this.bodies.length && indexB >= 0 && indexB < this.bodies.length) {
        const bodyA = this.bodies[indexA]
        const bodyB = this.bodies[indexB]
        this.adjustPhysicsModeFromJoint(bodyA, bodyB)
      }
    }
  }

  private buildBodyInfos() {
    const bones = this.mmd.mesh.skeleton.bones
    const boneIndexByName = new Map(bones.map((bone, index) => [bone.name, index]))

    for (let i = 0; i < this.mmd.pmx.rigidBodies.length; i++) {
      const params = this.mmd.pmx.rigidBodies[i]
      const boneIndex = (
        params.boneIndex >= 0 && params.boneIndex < bones.length
          ? params.boneIndex
          : boneIndexByName.get(params.name) ?? -1
      )
      const bone: Bone | null = boneIndex >= 0 ? bones[boneIndex] : null

      if (!bone)
        console.warn(`MMDAmmoWorkerPhysics: created unmapped rigid body "${params.name}".`)

      const shapeModelTransform = this.composeModelTransform(
        params.shapePosition,
        params.shapeRotation,
        this.temporaryMatrixA,
      ).clone()
      const bodyOffset = bone
        ? this.temporaryMatrixB
            .copy(this.mmd.mesh.skeleton.boneInverses[boneIndex])
            .multiply(this.mmd.mesh.bindMatrix)
            .multiply(shapeModelTransform)
            .clone()
        : shapeModelTransform.clone()

      this.bodies.push({
        bodyOffset,
        bodyOffsetInverse: bodyOffset.clone().invert(),
        bone,
        index: i,
        localPosition: new Vector3(),
        localQuaternion: new Quaternion(),
        physicsMode: params.physicsMode,
        shapeModelTransform,
      })
    }
  }

  private buildDescriptors(): AmmoRigidBodyDescriptor[] {
    this.readRootTransform()
    this.mmd.mesh.updateMatrixWorld(true)

    return this.mmd.pmx.rigidBodies.map((params, index) => {
      const info = this.bodies[index]
      const transform = info.bone
        ? this.getBodyWorldMatrixFromBone(info, this.temporaryMatrixA)
        : this.temporaryMatrixA.copy(this.physicsRootMatrix).multiply(info.shapeModelTransform)
      transform.decompose(
        this.temporaryPosition,
        this.temporaryQuaternion,
        this.temporaryScale,
      )
      this.initialTransforms[index * FLOATS_PER_BODY] = this.temporaryPosition.x
      this.initialTransforms[index * FLOATS_PER_BODY + 1] = this.temporaryPosition.y
      this.initialTransforms[index * FLOATS_PER_BODY + 2] = this.temporaryPosition.z
      this.initialTransforms[index * FLOATS_PER_BODY + 3] = this.temporaryQuaternion.x
      this.initialTransforms[index * FLOATS_PER_BODY + 4] = this.temporaryQuaternion.y
      this.initialTransforms[index * FLOATS_PER_BODY + 5] = this.temporaryQuaternion.z
      this.initialTransforms[index * FLOATS_PER_BODY + 6] = this.temporaryQuaternion.w

      return {
        angularDamping: params.angularDamping,
        collisionGroup: params.collisionGroup,
        collisionMask: params.collisionMask,
        friction: params.friction,
        initialPosition: [this.temporaryPosition.x, this.temporaryPosition.y, this.temporaryPosition.z],
        initialQuaternion: [
          this.temporaryQuaternion.x,
          this.temporaryQuaternion.y,
          this.temporaryQuaternion.z,
          this.temporaryQuaternion.w,
        ],
        linearDamping: params.linearDamping,
        mass: params.mass,
        physicsMode: info.physicsMode,
        repulsion: params.repulsion,
        shapePosition: [params.shapePosition[0], params.shapePosition[1], params.shapePosition[2]],
        shapeRotation: [params.shapeRotation[0], params.shapeRotation[1], params.shapeRotation[2]],
        shapeSize: [params.shapeSize[0], params.shapeSize[1], params.shapeSize[2]],
        shapeType: params.shapeType,
      }
    })
  }

  private buildJointDescriptors(): AmmoJointDescriptor[] {
    return this.mmd.pmx.joints.map(joint => ({
      position: [joint.position[0], joint.position[1], joint.position[2]],
      positionMax: [joint.positionMax[0], joint.positionMax[1], joint.positionMax[2]],
      positionMin: [joint.positionMin[0], joint.positionMin[1], joint.positionMin[2]],
      rigidbodyIndexA: joint.rigidbodyIndexA,
      rigidbodyIndexB: joint.rigidbodyIndexB,
      rotation: [joint.rotation[0], joint.rotation[1], joint.rotation[2]],
      rotationMax: [joint.rotationMax[0], joint.rotationMax[1], joint.rotationMax[2]],
      rotationMin: [joint.rotationMin[0], joint.rotationMin[1], joint.rotationMin[2]],
      springPosition: [joint.springPosition[0], joint.springPosition[1], joint.springPosition[2]],
      springRotation: [joint.springRotation[0], joint.springRotation[1], joint.springRotation[2]],
    }))
  }

  private buildTopologicallySortedDynamicBodies(): WorkerBodyInfo[] {
    const dynamicBodies: { depth: number, index: number, info: WorkerBodyInfo }[] = []
    const getBoneDepth = (bone: Bone | null): number => {
      let depth = 0
      let current = bone?.parent
      while (current && 'isBone' in current && current.isBone === true) {
        depth++
        current = current.parent
      }
      return depth
    }

    for (let i = 0; i < this.bodies.length; i++) {
      const info = this.bodies[i]
      if (!info.bone || info.physicsMode === Pmx.RigidBody.PhysicsMode.FollowBone)
        continue

      dynamicBodies.push({ depth: getBoneDepth(info.bone), index: i, info })
    }

    dynamicBodies.sort((a, b) => a.depth - b.depth || a.index - b.index)
    return dynamicBodies.map(item => item.info)
  }

  private composeFromBuffer(buffer: Float32Array, index: number, target: Matrix4): Matrix4 {
    const offset = index * FLOATS_PER_BODY
    return target.compose(
      this.temporaryPosition.set(buffer[offset], buffer[offset + 1], buffer[offset + 2]),
      this.temporaryQuaternion.set(
        buffer[offset + 3],
        buffer[offset + 4],
        buffer[offset + 5],
        buffer[offset + 6],
      ),
      this.temporaryScale.set(1, 1, 1),
    )
  }

  private composeModelTransform(
    position: readonly [number, number, number],
    rotation: readonly [number, number, number],
    target: Matrix4,
  ): Matrix4 {
    this.temporaryPosition.fromArray(position)
    this.temporaryQuaternion.setFromEuler(
      new Euler(rotation[0], rotation[1], rotation[2], 'YXZ'),
    )
    return target.compose(
      this.temporaryPosition,
      this.temporaryQuaternion,
      this.temporaryScale.set(1, 1, 1),
    )
  }

  /** Writes every body's current world transform (from bone poses) into `target`. */
  private fillCurrentBodyTransforms(target: Float32Array): Float32Array {
    this.readRootTransform()
    this.mmd.mesh.updateMatrixWorld(true)
    for (let i = 0; i < this.bodies.length; i++) {
      const info = this.bodies[i]
      const transform = info.bone
        ? this.getBodyWorldMatrixFromBone(info, this.temporaryMatrixA)
        : this.temporaryMatrixA.copy(this.physicsRootMatrix).multiply(info.shapeModelTransform)
      transform.decompose(
        this.temporaryPosition,
        this.temporaryQuaternion,
        this.temporaryScale,
      )
      const offset = i * FLOATS_PER_BODY
      target[offset] = this.temporaryPosition.x
      target[offset + 1] = this.temporaryPosition.y
      target[offset + 2] = this.temporaryPosition.z
      target[offset + 3] = this.temporaryQuaternion.x
      target[offset + 4] = this.temporaryQuaternion.y
      target[offset + 5] = this.temporaryQuaternion.z
      target[offset + 6] = this.temporaryQuaternion.w
    }
    return target
  }

  private fillKinematicBuffer() {
    const buffer = this.client.kinematicIn
    for (let i = 0; i < this.bodies.length; i++) {
      const info = this.bodies[i]
      if (
        info.physicsMode !== Pmx.RigidBody.PhysicsMode.FollowBone
        && this.bodyStates[i] !== 0
      ) {
        continue
      }

      const transform = info.bone
        ? this.getBodyWorldMatrixFromBone(info, this.temporaryMatrixA)
        : this.temporaryMatrixA.copy(this.physicsRootMatrix).multiply(info.shapeModelTransform)
      transform.decompose(
        this.temporaryPosition,
        this.temporaryQuaternion,
        this.temporaryScale,
      )
      const offset = i * FLOATS_PER_BODY
      buffer[offset] = this.temporaryPosition.x
      buffer[offset + 1] = this.temporaryPosition.y
      buffer[offset + 2] = this.temporaryPosition.z
      buffer[offset + 3] = this.temporaryQuaternion.x
      buffer[offset + 4] = this.temporaryQuaternion.y
      buffer[offset + 5] = this.temporaryQuaternion.z
      buffer[offset + 6] = this.temporaryQuaternion.w
    }
  }

  private getBodyWorldMatrixFromBone(info: WorkerBodyInfo, target: Matrix4): Matrix4 {
    const boneModelMatrix = this.temporaryMatrixB
      .copy(this.inverseRootMatrix)
      .multiply(info.bone!.matrixWorld)
    target.copy(boneModelMatrix).multiply(info.bodyOffset)
    return this.temporaryMatrixC.copy(this.physicsRootMatrix).multiply(target)
  }

  /**
   * Repeats the last simulated pose while the worker is busy: the bones have
   * been restored to the animated pose since. Bone-local, so it stays attached.
   */
  private holdPose() {
    for (const info of this.dynamicBodiesInTopologicalOrder) {
      info.bone!.quaternion.copy(info.localQuaternion)
      if (info.physicsMode === Pmx.RigidBody.PhysicsMode.Physics)
        info.bone!.position.copy(info.localPosition)
    }
  }

  private modelToBoneLocal(bone: Bone, modelTransform: Matrix4, target: Matrix4) {
    const parent = bone.parent
    if (parent && 'isBone' in parent && parent.isBone === true) {
      const parentModel = this.temporaryMatrixA
        .copy(this.inverseRootMatrix)
        .multiply(parent.matrixWorld)
      target.copy(parentModel).invert().multiply(modelTransform)
    }
    else {
      target.copy(modelTransform)
    }
  }

  private readRootTransform() {
    const mesh = this.mmd.mesh
    mesh.updateMatrixWorld(true)
    mesh.matrixWorld.decompose(
      this.temporaryPosition,
      this.rootQuaternion,
      this.temporaryScale,
    )
    this.inverseRootMatrix.copy(mesh.matrixWorld).invert()
    this.physicsRootMatrix.compose(
      this.temporaryPosition,
      this.rootQuaternion,
      this.temporaryScale.set(1, 1, 1),
    )
  }

  private syncBonesFromBuffer(buffer: Float32Array) {
    this.readRootTransform()

    for (const info of this.dynamicBodiesInTopologicalOrder) {
      this.composeFromBuffer(buffer, info.index, this.temporaryMatrixA)
      // world -> model (drop scale), then into bone bind space.
      this.temporaryMatrixB.copy(this.inversePoseRootMatrix).multiply(this.temporaryMatrixA)
      this.temporaryMatrixB.decompose(
        this.temporaryPosition,
        this.temporaryQuaternion,
        this.temporaryScale,
      )
      this.temporaryMatrixB.compose(
        this.temporaryPosition,
        this.temporaryQuaternion,
        this.temporaryScale.set(1, 1, 1),
      ).multiply(info.bodyOffsetInverse)

      const bone = info.bone!
      const preservedWorldPosition = info.physicsMode === Pmx.RigidBody.PhysicsMode.PhysicsWithBone
        ? bone.getWorldPosition(this.temporaryPositionB)
        : null

      this.modelToBoneLocal(bone, this.temporaryMatrixB, this.temporaryMatrixC)
      this.temporaryMatrixC.decompose(
        this.temporaryPosition,
        this.temporaryQuaternion,
        this.temporaryScale,
      )
      bone.quaternion.copy(this.temporaryQuaternion).normalize()

      if (preservedWorldPosition) {
        const parent = bone.parent
        if (parent)
          parent.worldToLocal(preservedWorldPosition)
        bone.position.copy(preservedWorldPosition)
      }
      else {
        bone.position.copy(this.temporaryPosition)
      }

      info.localPosition.copy(bone.position)
      info.localQuaternion.copy(bone.quaternion)
      bone.updateMatrixWorld(true)
    }
    this.hasPose = true
  }
}

export const createMMDAmmoWorkerPhysics = (
  options: MMDAmmoWorkerOptions = {},
): ((mmd: MMD) => PhysicsService) => mmd => new AmmoWorkerPhysicsService(mmd, options)

export const createMMDAmmoWorkerPlugin = (
  options: MMDAmmoWorkerOptions = {},
): MMDLoaderPluginFactory => () => ({
  afterBuild: mmd => mmd.setPhysics(createMMDAmmoWorkerPhysics(options)),
  name: '@moeru/three-mmd-physics-ammo/worker',
})

export const MMDAmmoWorkerPlugin: MMDLoaderPluginFactory = createMMDAmmoWorkerPlugin()
