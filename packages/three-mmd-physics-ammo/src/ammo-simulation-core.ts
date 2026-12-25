/* eslint-disable new-cap */
import type Ammo from 'ammojs-typed'

import type { AmmoModule } from './ammo-runtime'

import { AmmoWorld } from './ammo-world'

export type AmmoQuat = readonly [number, number, number, number]
export type AmmoVec3 = readonly [number, number, number]

/** PMX physics modes, mirroring `PmxObject.RigidBody.PhysicsMode`. */
export const AMMO_PHYSICS_MODE_FOLLOW_BONE = 0
export const AMMO_PHYSICS_MODE_PHYSICS = 1
export const AMMO_PHYSICS_MODE_PHYSICS_WITH_BONE = 2

/** PMX shape types, mirroring `PmxObject.RigidBody.ShapeType`. */
export const AMMO_SHAPE_SPHERE = 0
export const AMMO_SHAPE_BOX = 1
export const AMMO_SHAPE_CAPSULE = 2

/** Floats per body in the flat transform buffers: px, py, pz, qx, qy, qz, qw. */
export const FLOATS_PER_BODY = 7

export interface AmmoJointDescriptor {
  position: AmmoVec3
  positionMax: AmmoVec3
  positionMin: AmmoVec3
  rigidbodyIndexA: number
  rigidbodyIndexB: number
  rotation: AmmoVec3
  rotationMax: AmmoVec3
  rotationMin: AmmoVec3
  springPosition: AmmoVec3
  springRotation: AmmoVec3
}

export interface AmmoRigidBodyDescriptor {
  angularDamping: number
  collisionGroup: number
  collisionMask: number
  friction: number
  initialPosition: AmmoVec3
  initialQuaternion: AmmoQuat
  linearDamping: number
  mass: number
  physicsMode: number
  repulsion: number
  shapePosition: AmmoVec3
  shapeRotation: AmmoVec3
  shapeSize: AmmoVec3
  shapeType: number
}

export interface AmmoSimulationScene {
  gravity?: AmmoVec3
  joints: readonly AmmoJointDescriptor[]
  rigidBodies: readonly AmmoRigidBodyDescriptor[]
}

interface BodyRecord {
  body: Ammo.btRigidBody
  constructionInfo: Ammo.btRigidBodyConstructionInfo
  initialPosition: AmmoVec3
  initialQuaternion: AmmoQuat
  kinematicToggle: boolean
  motionState: Ammo.btDefaultMotionState
  physicsMode: number
  shape: Ammo.btCollisionShape
  temporalKinematic: boolean
}

interface TransformValue {
  position: [number, number, number]
  quaternion: [number, number, number, number]
}

const CF_KINEMATIC_OBJECT = 2
const CF_NO_CONTACT_RESPONSE = 4
const DISABLE_DEACTIVATION = 4
const BT_CONSTRAINT_STOP_ERP = 2

const normalizeAngle = (value: number): number => {
  const twoPi = Math.PI * 2
  const normalized = value % twoPi
  if (normalized < -Math.PI)
    return normalized + twoPi
  if (normalized > Math.PI)
    return normalized - twoPi
  return normalized
}

/** Converts a YXZ Euler rotation (PMX/Babylon convention) to a quaternion. */
export const eulerYXZToQuaternion = (rotation: AmmoVec3): [number, number, number, number] => {
  const [x, y, z] = rotation
  const cx = Math.cos(x / 2)
  const sx = Math.sin(x / 2)
  const cy = Math.cos(y / 2)
  const sy = Math.sin(y / 2)
  const cz = Math.cos(z / 2)
  const sz = Math.sin(z / 2)
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ]
}

export const multiplyQuaternions = (
  a: AmmoQuat,
  b: AmmoQuat,
): [number, number, number, number] => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]

export const rotateVector = (
  quaternion: AmmoQuat,
  vector: AmmoVec3,
): [number, number, number] => {
  const rotated = multiplyQuaternions(
    multiplyQuaternions(quaternion, [vector[0], vector[1], vector[2], 0]),
    [-quaternion[0], -quaternion[1], -quaternion[2], quaternion[3]],
  )
  return [rotated[0], rotated[1], rotated[2]]
}

/** Applies `outer * inner` to a transform value. */
export const multiplyTransforms = (outer: TransformValue, inner: TransformValue): TransformValue => {
  const rotated = rotateVector(outer.quaternion, inner.position)
  const quaternion = multiplyQuaternions(outer.quaternion, inner.quaternion)
  const length = Math.hypot(quaternion[0], quaternion[1], quaternion[2], quaternion[3]) || 1
  return {
    position: [
      outer.position[0] + rotated[0],
      outer.position[1] + rotated[1],
      outer.position[2] + rotated[2],
    ],
    quaternion: [
      quaternion[0] / length,
      quaternion[1] / length,
      quaternion[2] / length,
      quaternion[3] / length,
    ],
  }
}

export const invertTransform = (transform: TransformValue): TransformValue => {
  const [qx, qy, qz, qw] = transform.quaternion
  const inverse: AmmoQuat = [-qx, -qy, -qz, qw]
  const rotated = rotateVector(inverse, transform.position)
  return {
    position: [-rotated[0], -rotated[1], -rotated[2]],
    quaternion: [inverse[0], inverse[1], inverse[2], inverse[3]],
  }
}

const descriptorTransform = (position: AmmoVec3, rotation: AmmoVec3): TransformValue => ({
  position: [position[0], position[1], position[2]],
  quaternion: eulerYXZToQuaternion(rotation),
})

/**
 * Pure Bullet simulation core with no Three.js scene dependency.
 *
 * Bodies are driven through flat `Float32Array` buffers (7 floats per body:
 * position xyz, quaternion xyzw). Kinematic input overwrites bodies that
 * follow a bone or were toggled kinematic; the step writes every body's
 * world transform back to the output buffer.
 */
export class AmmoSimulationCore {
  public readonly bodyCount: number

  private readonly ammo: AmmoModule
  private readonly bodies: Array<BodyRecord | null>
  private readonly bodyStates: Uint8Array
  private readonly constraints: Ammo.btGeneric6DofSpringConstraint[] = []
  private disposed = false
  private gravity: AmmoVec3 = [0, -98, 0]
  private readonly temporaryAmmoQuaternion: Ammo.btQuaternion
  private readonly temporaryAmmoTransform: Ammo.btTransform
  private readonly temporaryAmmoVector: Ammo.btVector3
  private readonly world: AmmoWorld

  public constructor(ammo: AmmoModule, scene: AmmoSimulationScene) {
    this.ammo = ammo
    this.world = new AmmoWorld(ammo)
    this.bodyCount = scene.rigidBodies.length
    this.bodies = []
    this.bodies.length = this.bodyCount
    this.bodies.fill(null)
    this.bodyStates = new Uint8Array(this.bodyCount).fill(1)
    this.temporaryAmmoVector = new ammo.btVector3(0, 0, 0)
    this.temporaryAmmoQuaternion = new ammo.btQuaternion(0, 0, 0, 1)
    this.temporaryAmmoTransform = new ammo.btTransform()
    this.temporaryAmmoTransform.setIdentity()

    if (scene.gravity)
      this.gravity = scene.gravity

    for (let i = 0; i < scene.rigidBodies.length; i++)
      this.buildBody(scene.rigidBodies[i], i)

    this.buildConstraints(scene)

    this.setGravity(this.gravity)
    this.reset()
  }

  /**
   * Writes transforms for kinematic bodies (follow-bone or toggled) from
   * `input`. Temporal-kinematic bodies right after a reset keep the
   * transform they were reset to, mirroring the main-thread model.
   */
  public applyKinematicTransforms(input: Float32Array) {
    for (let i = 0; i < this.bodyCount; i++) {
      const record = this.bodies[i]
      if (
        !record
        || (record.physicsMode !== AMMO_PHYSICS_MODE_FOLLOW_BONE && !record.kinematicToggle)
      ) {
        continue
      }

      const offset = i * FLOATS_PER_BODY
      this.writeBodyTransform(record, {
        position: [input[offset], input[offset + 1], input[offset + 2]],
        quaternion: [input[offset + 3], input[offset + 4], input[offset + 5], input[offset + 6]],
      })
    }
  }

  /** Mirrors `MmdAmmoPhysicsModel.commitBodyStates`: 0 toggles a body kinematic. */
  public commitBodyStates(states: Uint8Array) {
    const count = Math.min(states.length, this.bodyCount)
    for (let i = 0; i < count; i++) {
      const record = this.bodies[i]
      if (!record || record.physicsMode === AMMO_PHYSICS_MODE_FOLLOW_BONE)
        continue

      const state = states[i]
      this.bodyStates[i] = state
      this.setKinematicToggle(record, state === 0)
    }
  }

  public dispose() {
    if (this.disposed)
      return

    this.disposed = true

    for (let i = this.constraints.length - 1; i >= 0; i--) {
      const constraint = this.constraints[i]
      this.world.world.removeConstraint(constraint)
      this.ammo.destroy(constraint)
    }
    this.constraints.length = 0

    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const record = this.bodies[i]
      if (!record)
        continue
      this.world.world.removeRigidBody(record.body)
      this.ammo.destroy(record.body)
      this.ammo.destroy(record.constructionInfo)
      this.ammo.destroy(record.motionState)
      this.ammo.destroy(record.shape)
      this.bodies[i] = null
    }

    this.ammo.destroy(this.temporaryAmmoTransform)
    this.ammo.destroy(this.temporaryAmmoQuaternion)
    this.ammo.destroy(this.temporaryAmmoVector)
    this.world.dispose()
  }

  /**
   * Carries every body along a root delta transform (position + quaternion),
   * rotating dynamic velocities so the motion does not read as a push.
   */
  public followRootMotion(position: AmmoVec3, quaternion: AmmoQuat) {
    const lengthSq = position[0] ** 2 + position[1] ** 2 + position[2] ** 2
    if (lengthSq < 1e-12 && Math.abs(quaternion[3]) > 1 - 1e-12)
      return

    const delta: TransformValue = {
      position: [position[0], position[1], position[2]],
      quaternion: [quaternion[0], quaternion[1], quaternion[2], quaternion[3]],
    }

    for (const record of this.bodies) {
      if (!record)
        continue

      const moved = multiplyTransforms(delta, this.readBodyTransform(record.body))
      this.writeBodyTransform(record, moved)
      record.body.setCenterOfMassTransform(this.temporaryAmmoTransform)

      if (record.physicsMode !== AMMO_PHYSICS_MODE_FOLLOW_BONE) {
        const linear = record.body.getLinearVelocity()
        const angular = record.body.getAngularVelocity()
        this.rotateVelocity(
          record,
          [linear.x(), linear.y(), linear.z()],
          quaternion,
          false,
        )
        this.rotateVelocity(
          record,
          [angular.x(), angular.y(), angular.z()],
          quaternion,
          true,
        )
      }
    }
  }

  /** Reads every body's world transform into `output` (7 floats per body). */
  public readTransforms(output: Float32Array) {
    for (let i = 0; i < this.bodyCount; i++) {
      const record = this.bodies[i]
      const offset = i * FLOATS_PER_BODY
      if (!record) {
        output[offset + 6] = 1
        continue
      }

      const transform = this.readBodyTransform(record.body)
      output[offset] = transform.position[0]
      output[offset + 1] = transform.position[1]
      output[offset + 2] = transform.position[2]
      output[offset + 3] = transform.quaternion[0]
      output[offset + 4] = transform.quaternion[1]
      output[offset + 5] = transform.quaternion[2]
      output[offset + 6] = transform.quaternion[3]
    }
  }

  /**
   * Resets every body to `transforms` (7 floats per body) when provided,
   * falling back to the construction-time initial transform per body.
   * Mirrors the main-thread model, which re-seeds bodies from current
   * bone poses on initialize/reset.
   */
  public reset(transforms?: Float32Array) {
    for (let i = 0; i < this.bodyCount; i++) {
      const record = this.bodies[i]
      if (!record)
        continue

      const offset = i * FLOATS_PER_BODY
      const hasTransform = transforms !== undefined && offset + 6 < transforms.length
      this.writeBodyTransform(record, hasTransform
        ? {
            position: [transforms[offset], transforms[offset + 1], transforms[offset + 2]],
            quaternion: [
              transforms[offset + 3],
              transforms[offset + 4],
              transforms[offset + 5],
              transforms[offset + 6],
            ],
          }
        : {
            position: [record.initialPosition[0], record.initialPosition[1], record.initialPosition[2]],
            quaternion: [
              record.initialQuaternion[0],
              record.initialQuaternion[1],
              record.initialQuaternion[2],
              record.initialQuaternion[3],
            ],
          })
      this.zeroBodyVelocity(record)

      if (record.physicsMode !== AMMO_PHYSICS_MODE_FOLLOW_BONE)
        this.setTemporalKinematic(record, true)
    }
  }

  public setGravity(gravity: AmmoVec3) {
    this.gravity = [gravity[0], gravity[1], gravity[2]]
    this.temporaryAmmoVector.setValue(gravity[0], gravity[1], gravity[2])
    this.world.world.setGravity(this.temporaryAmmoVector)
  }

  /** Applies kinematic input, steps Bullet, and writes all transforms out. */
  public step(delta: number, kinematicIn: Float32Array, dynamicOut: Float32Array) {
    if (this.disposed)
      return

    this.applyKinematicTransforms(kinematicIn)
    this.world.step(delta)
    this.finishTemporalKinematics()
    this.readTransforms(dynamicOut)
  }

  private buildBody(descriptor: AmmoRigidBodyDescriptor, index: number) {
    const shapeResult = this.createShape(descriptor)
    if (!shapeResult)
      return

    const transform = this.temporaryAmmoTransform
    transform.setIdentity()
    this.temporaryAmmoVector.setValue(
      descriptor.initialPosition[0],
      descriptor.initialPosition[1],
      descriptor.initialPosition[2],
    )
    this.temporaryAmmoQuaternion.setValue(
      descriptor.initialQuaternion[0],
      descriptor.initialQuaternion[1],
      descriptor.initialQuaternion[2],
      descriptor.initialQuaternion[3],
    )
    transform.setOrigin(this.temporaryAmmoVector)
    transform.setRotation(this.temporaryAmmoQuaternion)

    // btDefaultMotionState copies the transform, so reuse is safe here.
    const motionState = new this.ammo.btDefaultMotionState(transform)
    const mass = descriptor.physicsMode === AMMO_PHYSICS_MODE_FOLLOW_BONE ? 0 : descriptor.mass
    const localInertia = new this.ammo.btVector3(0, 0, 0)
    if (mass !== 0)
      shapeResult.shape.calculateLocalInertia(mass, localInertia)

    const constructionInfo = new this.ammo.btRigidBodyConstructionInfo(
      mass,
      motionState,
      shapeResult.shape,
      localInertia,
    )
    constructionInfo.set_m_friction(descriptor.friction)
    constructionInfo.set_m_restitution(descriptor.repulsion)
    constructionInfo.set_m_linearDamping(descriptor.linearDamping)
    constructionInfo.set_m_angularDamping(descriptor.angularDamping)
    constructionInfo.set_m_additionalDamping(true)

    const body = new this.ammo.btRigidBody(constructionInfo)
    body.setDamping(descriptor.linearDamping, descriptor.angularDamping)
    body.setSleepingThresholds(0, 0)

    if (descriptor.physicsMode === AMMO_PHYSICS_MODE_FOLLOW_BONE) {
      body.setCollisionFlags(body.getCollisionFlags() | CF_KINEMATIC_OBJECT)
      body.setActivationState(DISABLE_DEACTIVATION)
    }
    if (descriptor.collisionMask === 0 || shapeResult.zeroVolume)
      body.setCollisionFlags(body.getCollisionFlags() | CF_NO_CONTACT_RESPONSE)

    this.world.world.addRigidBody(body, 1 << descriptor.collisionGroup, descriptor.collisionMask)

    this.bodies[index] = {
      body,
      constructionInfo,
      initialPosition: descriptor.initialPosition,
      initialQuaternion: descriptor.initialQuaternion,
      kinematicToggle: descriptor.physicsMode === AMMO_PHYSICS_MODE_FOLLOW_BONE,
      motionState,
      physicsMode: descriptor.physicsMode,
      shape: shapeResult.shape,
      temporalKinematic: false,
    }

    this.ammo.destroy(localInertia)
  }

  private buildConstraints(scene: AmmoSimulationScene) {
    for (const joint of scene.joints) {
      const indexA = joint.rigidbodyIndexA
      const indexB = joint.rigidbodyIndexB
      if (
        indexA < 0
        || indexA >= this.bodyCount
        || indexB < 0
        || indexB >= this.bodyCount
      ) {
        console.warn('AmmoSimulationCore: rigid body index out of range; skipped joint.')
        continue
      }

      const recordA = this.bodies[indexA]
      const recordB = this.bodies[indexB]
      if (!recordA || !recordB) {
        console.warn('AmmoSimulationCore: rigid body was not created; skipped joint.')
        continue
      }

      const descriptorA = scene.rigidBodies[indexA]
      const descriptorB = scene.rigidBodies[indexB]
      const jointTransform = descriptorTransform(joint.position, joint.rotation)
      const frameA = multiplyTransforms(
        invertTransform(descriptorTransform(descriptorA.shapePosition, descriptorA.shapeRotation)),
        jointTransform,
      )
      const frameB = multiplyTransforms(
        invertTransform(descriptorTransform(descriptorB.shapePosition, descriptorB.shapeRotation)),
        jointTransform,
      )

      const ammoFrameA = this.createAmmoTransform(frameA)
      const ammoFrameB = this.createAmmoTransform(frameB)
      const constraint = new this.ammo.btGeneric6DofSpringConstraint(
        recordA.body,
        recordB.body,
        ammoFrameA,
        ammoFrameB,
        true,
      )

      for (let axis = 0; axis < 6; axis++)
        constraint.setParam(BT_CONSTRAINT_STOP_ERP, 0.475, axis)

      for (let axis = 0; axis < 3; axis++) {
        const stiffness = joint.springPosition[axis]
        constraint.enableSpring(axis, stiffness !== 0)
        if (stiffness !== 0)
          constraint.setStiffness(axis, stiffness)
      }
      for (let axis = 0; axis < 3; axis++) {
        const stiffness = joint.springRotation[axis]
        constraint.enableSpring(axis + 3, stiffness !== 0)
        if (stiffness !== 0)
          constraint.setStiffness(axis + 3, stiffness)
      }

      this.setConstraintLimits(constraint, joint)

      this.world.world.addConstraint(constraint, false)
      this.constraints.push(constraint)
      this.ammo.destroy(ammoFrameB)
      this.ammo.destroy(ammoFrameA)
    }
  }

  private createAmmoTransform(transform: TransformValue): Ammo.btTransform {
    const origin = new this.ammo.btVector3(
      transform.position[0],
      transform.position[1],
      transform.position[2],
    )
    const rotation = new this.ammo.btQuaternion(
      transform.quaternion[0],
      transform.quaternion[1],
      transform.quaternion[2],
      transform.quaternion[3],
    )
    const ammoTransform = new this.ammo.btTransform(rotation, origin)
    this.ammo.destroy(rotation)
    this.ammo.destroy(origin)
    return ammoTransform
  }

  private createShape(descriptor: AmmoRigidBodyDescriptor): null | {
    shape: Ammo.btCollisionShape
    zeroVolume: boolean
  } {
    const [x, y, z] = descriptor.shapeSize

    switch (descriptor.shapeType) {
      case AMMO_SHAPE_BOX: {
        const halfExtents = new this.ammo.btVector3(x, y, z)
        const shape = new this.ammo.btBoxShape(halfExtents)
        this.ammo.destroy(halfExtents)
        return { shape, zeroVolume: x === 0 || y === 0 || z === 0 }
      }
      case AMMO_SHAPE_CAPSULE:
        return {
          shape: new this.ammo.btCapsuleShape(x, y),
          zeroVolume: x === 0 || y === 0,
        }
      case AMMO_SHAPE_SPHERE:
        return {
          shape: new this.ammo.btSphereShape(x),
          zeroVolume: x === 0,
        }
      default:
        console.warn(`AmmoSimulationCore: unknown shape type ${String(descriptor.shapeType)}; skipped rigid body.`)
        return null
    }
  }

  private finishTemporalKinematics() {
    for (const record of this.bodies) {
      if (record?.temporalKinematic)
        this.setTemporalKinematic(record, false)
    }
  }

  private makeKinematic(record: BodyRecord) {
    record.body.setCollisionFlags(record.body.getCollisionFlags() | CF_KINEMATIC_OBJECT)
    record.body.setActivationState(DISABLE_DEACTIVATION)
  }

  private readBodyTransform(body: Ammo.btRigidBody): TransformValue {
    const transform = body.getWorldTransform()
    const origin = transform.getOrigin()
    const rotation = transform.getRotation()
    return {
      position: [origin.x(), origin.y(), origin.z()],
      quaternion: [rotation.x(), rotation.y(), rotation.z(), rotation.w()],
    }
  }

  private restoreDynamic(record: BodyRecord) {
    this.zeroBodyVelocity(record)
    record.body.setCollisionFlags(record.body.getCollisionFlags() & ~CF_KINEMATIC_OBJECT)
    record.body.activate(true)
  }

  private rotateVelocity(
    record: BodyRecord,
    velocity: AmmoVec3,
    quaternion: AmmoQuat,
    angular: boolean,
  ) {
    const rotated = rotateVector(quaternion, velocity)
    this.temporaryAmmoVector.setValue(rotated[0], rotated[1], rotated[2])
    if (angular)
      record.body.setAngularVelocity(this.temporaryAmmoVector)
    else
      record.body.setLinearVelocity(this.temporaryAmmoVector)
  }

  private setConstraintLimits(
    constraint: Ammo.btGeneric6DofSpringConstraint,
    joint: AmmoJointDescriptor,
  ) {
    this.temporaryAmmoVector.setValue(joint.positionMin[0], joint.positionMin[1], joint.positionMin[2])
    constraint.setLinearLowerLimit(this.temporaryAmmoVector)
    this.temporaryAmmoVector.setValue(joint.positionMax[0], joint.positionMax[1], joint.positionMax[2])
    constraint.setLinearUpperLimit(this.temporaryAmmoVector)
    this.temporaryAmmoVector.setValue(
      normalizeAngle(joint.rotationMin[0]),
      normalizeAngle(joint.rotationMin[1]),
      normalizeAngle(joint.rotationMin[2]),
    )
    constraint.setAngularLowerLimit(this.temporaryAmmoVector)
    this.temporaryAmmoVector.setValue(
      normalizeAngle(joint.rotationMax[0]),
      normalizeAngle(joint.rotationMax[1]),
      normalizeAngle(joint.rotationMax[2]),
    )
    constraint.setAngularUpperLimit(this.temporaryAmmoVector)
  }

  private setKinematicToggle(record: BodyRecord, value: boolean) {
    if (record.kinematicToggle === value)
      return

    record.kinematicToggle = value
    if (record.temporalKinematic)
      return

    if (value)
      this.makeKinematic(record)
    else
      this.restoreDynamic(record)
  }

  private setTemporalKinematic(record: BodyRecord, value: boolean) {
    if (record.temporalKinematic === value)
      return

    record.temporalKinematic = value
    if (record.kinematicToggle)
      return

    if (value)
      this.makeKinematic(record)
    else
      this.restoreDynamic(record)
  }

  private writeBodyTransform(record: BodyRecord, transform: TransformValue) {
    this.temporaryAmmoVector.setValue(
      transform.position[0],
      transform.position[1],
      transform.position[2],
    )
    this.temporaryAmmoQuaternion.setValue(
      transform.quaternion[0],
      transform.quaternion[1],
      transform.quaternion[2],
      transform.quaternion[3],
    )
    this.temporaryAmmoTransform.setOrigin(this.temporaryAmmoVector)
    this.temporaryAmmoTransform.setRotation(this.temporaryAmmoQuaternion)
    record.body.setWorldTransform(this.temporaryAmmoTransform)
    record.motionState.setWorldTransform(this.temporaryAmmoTransform)
    record.body.activate(true)
    this.world.world.updateSingleAabb(record.body)
  }

  private zeroBodyVelocity(record: BodyRecord) {
    this.temporaryAmmoVector.setValue(0, 0, 0)
    record.body.setLinearVelocity(this.temporaryAmmoVector)
    record.body.setAngularVelocity(this.temporaryAmmoVector)
    record.body.clearForces()
  }
}
