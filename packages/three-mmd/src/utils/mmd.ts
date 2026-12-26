import type { AnimationAction, AnimationMixer, Material, SkinnedMesh, Texture } from 'three'

import type { PhysicsFactory, PhysicsService } from '../physics/physics-service'
import type { MMDAnimationUserData, MMDPropertyTrackData } from './build-animation'

import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import { Quaternion, Vector3 } from 'three'

import { MMDMaterialMorphs } from '../materials/morph-controller'
import { GrantSolver } from '../physics/grant-solver'
import { MMDIKSolver } from '../physics/mmd-ik-solver'
import { MMDBoneMorphs } from './bone-morphs'
import { installMMDMorphTargets } from './build-geometry'
import { MMDUvMorphs } from './uv-morphs'

export interface MMDUpdateOptions {
  grant?: boolean
  ik?: boolean
  physics?: boolean
}

interface AxisLimitedBone {
  axis: Vector3
  /** The animated rotation, before it was projected onto the axis. */
  base: Quaternion
  index: number
  /** The final rotation of the previous frame, to tell whether the bone was left untouched. */
  output: Quaternion
}

/**
 * Replaces the axis of a rotation with the fixed axis, keeping its angle. This
 * is how MMD and babylon-mmd evaluate bones with a PMX fixed axis.
 */
const projectOntoAxis = (rotation: Quaternion, axis: Vector3): void => {
  let { w, x, y, z } = rotation
  if (w < 0) {
    x = -x
    y = -y
    z = -z
    w = -w
  }

  const length = Math.hypot(x, y, z)
  if (axis.lengthSq() === 0 || length < 1e-8) {
    rotation.identity()
    return
  }

  const angle = 2 * Math.atan2(length, w)
  rotation.setFromAxisAngle(axis, x * axis.x + y * axis.y + z * axis.z < 0 ? -angle : angle)
}

const getActiveActions = (mixer: AnimationMixer): readonly AnimationAction[] => {
  const internal = mixer as unknown as {
    _actions?: AnimationAction[]
    _nActiveActions?: number
  }
  return internal._actions?.slice(0, internal._nActiveActions) ?? []
}

const getPropertyFrameIndex = (propertyTrack: MMDPropertyTrackData, actionTime: number) => {
  const frameNumber = actionTime * 30
  let low = 0
  let high = propertyTrack.frameNumbers.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (propertyTrack.frameNumbers[middle] <= frameNumber)
      low = middle + 1
    else
      high = middle
  }

  return low - 1
}

const isTexture = (value: unknown): value is Texture => (
  typeof value === 'object'
  && value !== null
  && 'isTexture' in value
  && (value as { isTexture?: unknown }).isTexture === true
)

/**
 * MMD model shell: holds parsed PMX, skinned mesh, IK/grants, and pluggable physics strategy.
 * Lifecycle methods update scale/physics, helpers expose collider/joint visualization when available.
 */
export class MMD {
  public grantSolver: GrantSolver
  public ikSolver: MMDIKSolver
  public mesh: SkinnedMesh
  public physics?: PhysicsService
  public pmx: PmxObject
  public scale: number

  private readonly animationControlledIKBones = new Map<number, boolean>()
  private animationControlledVisible: boolean | undefined
  private animationPose?: { position: Vector3, rotation: Quaternion }[]
  private readonly axisLimitedBones: AxisLimitedBone[]
  private axisLimitsApplied = false
  private readonly boneMorphs: MMDBoneMorphs
  private readonly boneOrder: number[]
  private readonly currentAnimationIKStates = new Map<number, boolean>()
  private readonly currentAnimationIKWeights = new Map<number, number>()
  private disposed = false
  private readonly ikBoneIndicesByName = new Map<string, number>()
  private ikRotations: Quaternion[]
  private readonly materialMorphs: MMDMaterialMorphs
  private readonly normalizedIkBoneIndicesByName = new Map<string, number>()
  private readonly uvMorphs: MMDUvMorphs

  constructor(pmx: PmxObject, mesh: SkinnedMesh) {
    this.pmx = pmx
    this.mesh = mesh
    this.scale = 1
    installMMDMorphTargets(pmx, mesh)
    this.materialMorphs = new MMDMaterialMorphs(pmx, mesh)
    this.boneMorphs = new MMDBoneMorphs(pmx, mesh)
    this.uvMorphs = new MMDUvMorphs(pmx, mesh)
    this.ikRotations = pmx.bones.map(() => new Quaternion())
    this.ikSolver = new MMDIKSolver(mesh, pmx, this.ikRotations)
    this.grantSolver = new GrantSolver(mesh, pmx, this.ikRotations)
    pmx.bones.forEach((bone, boneIndex) => {
      if (bone.ik === undefined)
        return

      this.ikBoneIndicesByName.set(bone.name, boneIndex)

      const normalizedName = bone.name.normalize('NFKC')
      if (!this.normalizedIkBoneIndicesByName.has(normalizedName))
        this.normalizedIkBoneIndicesByName.set(normalizedName, boneIndex)
    })
    this.axisLimitedBones = pmx.bones.flatMap((bone, index) => bone.axisLimit === undefined
      ? []
      : [{
          axis: new Vector3().fromArray(bone.axisLimit).normalize(),
          base: new Quaternion(),
          index,
          output: new Quaternion(),
        }])
    this.boneOrder = pmx.bones.map((_, index) => index).sort((a, b) =>
      pmx.bones[a].transformOrder - pmx.bones[b].transformOrder || a - b,
    )
  }

  /** Evaluates post-physics bones after the physics service writes back its pose. */
  public afterPhysics(options: MMDUpdateOptions = {}) {
    this.updateBones(true, options)
    this.boneMorphs.endFrame()
    this.grantSolver.endFrame()
    this.ikSolver.endFrame()
    this.recordAxisLimitOutputs()
  }

  /** Restores unchanged solver output, captures the input, and evaluates pre-physics bones. */
  public beforePhysics(options: MMDUpdateOptions = {}) {
    this.materialMorphs.update()
    this.uvMorphs.update()
    this.restoreAxisLimitInputs()
    this.boneMorphs.restore()
    this.grantSolver.beginFrame()
    this.ikSolver.beginFrame()
    const bones = this.mesh.skeleton.bones
    this.animationPose ??= bones.map(bone => ({
      position: bone.position.clone(),
      rotation: bone.quaternion.clone(),
    }))
    this.animationPose.forEach((pose, index) => {
      pose.position.copy(bones[index].position)
      pose.rotation.copy(bones[index].quaternion)
    })
    this.applyAxisLimits()
    this.boneMorphs.apply()
    this.updateBones(false, options)
  }

  /**
   * Restores the skeletal pose sampled by the previous animation frame.
   *
   * Call this immediately before the animation mixer updates the mesh.
   */
  public beforeUpdate() {
    this.animationPose?.forEach((pose, index) => {
      const bone = this.mesh.skeleton.bones[index]
      bone.position.copy(pose.position)
      bone.quaternion.copy(pose.rotation)
    })
    this.axisLimitsApplied = false
    this.boneMorphs.reset()
    this.grantSolver.reset()
    this.ikSolver.reset()
  }

  public dispose() {
    if (this.disposed)
      return

    this.disposed = true
    this.physics?.dispose?.()
    this.physics = undefined
    this.animationPose = undefined

    this.mesh.geometry.dispose()
    this.mesh.skeleton.dispose()
    this.mesh.customDepthMaterial?.dispose()
    this.mesh.customDistanceMaterial?.dispose()

    const materials = Array.isArray(this.mesh.material) ? this.mesh.material : [this.mesh.material]
    const textures = new Set<Texture>()
    const disposedMaterials = new Set<Material>()

    for (const material of materials) {
      if (material == null || disposedMaterials.has(material))
        continue

      disposedMaterials.add(material)
      for (const value of Object.values(material) as unknown[]) {
        if (isTexture(value))
          textures.add(value)
      }
      material.dispose()
    }

    for (const texture of textures)
      texture.dispose()
  }

  public setPhysics(createPhysics: PhysicsFactory) {
    if (this.physics)
      throw new Error('MMD: Physics has already been installed.')

    const physics = createPhysics(this)
    this.physics = physics
    physics.setScalar?.(this.scale)
  }

  public setScalar(scale: number) {
    if (this.scale === scale)
      return

    this.scale = scale
    this.mesh.scale.setScalar(scale)
    this.mesh.updateMatrixWorld(true)
    this.physics?.setScalar?.(scale)
  }

  /**
   * Applies MMD-specific pose processing after an animation mixer updates the mesh.
   *
   * The ordering is significant: the mixer pose is cached before IK and append
   * transforms mutate the bones, so the next frame can start from an unmodified
   * animation pose. Call beforeUpdate() before advancing an external mixer.
   */
  public update(delta: number, options: MMDUpdateOptions = {}) {
    this.beforePhysics(options)
    if (options.physics !== false)
      this.physics?.update(delta)
    this.afterPhysics(options)
  }

  public updateAnimation(mixer?: AnimationMixer) {
    this.currentAnimationIKStates.clear()
    this.currentAnimationIKWeights.clear()
    let animationVisible: boolean | undefined
    let animationVisibleWeight = -1

    if (mixer != null) {
      const animationActions = getActiveActions(mixer)

      for (const action of animationActions) {
        const propertyTrack = (action.getClip().userData as MMDAnimationUserData).propertyTrack
        if (propertyTrack == null)
          continue

        const weight = action.getEffectiveWeight()
        if (weight <= 0 || propertyTrack.frameNumbers.length === 0)
          continue

        const frameIndex = getPropertyFrameIndex(propertyTrack, action.time)
        if (frameIndex < 0)
          continue

        const visible = propertyTrack.visible?.[frameIndex]
        if (visible != null && weight > animationVisibleWeight) {
          animationVisibleWeight = weight
          animationVisible = visible
        }

        for (let i = 0; i < propertyTrack.ikBoneNames.length; i++) {
          const ikBoneName = propertyTrack.ikBoneNames[i]
          const boneIndex = this.ikBoneIndicesByName.get(ikBoneName)
            ?? this.normalizedIkBoneIndicesByName.get(ikBoneName.normalize('NFKC'))
          if (boneIndex === undefined)
            continue

          const enabled = propertyTrack.ikStates[i]?.[frameIndex]
          if (enabled == null)
            continue

          const currentWeight = this.currentAnimationIKWeights.get(boneIndex)
          if (currentWeight !== undefined && currentWeight >= weight)
            continue

          this.currentAnimationIKWeights.set(boneIndex, weight)
          this.currentAnimationIKStates.set(boneIndex, enabled)
        }
      }
    }

    for (const [boneIndex, enabled] of this.currentAnimationIKStates) {
      if (!this.animationControlledIKBones.has(boneIndex))
        this.animationControlledIKBones.set(boneIndex, this.ikSolver.isEnabled(boneIndex))
      if (this.ikSolver.isEnabled(boneIndex) !== enabled)
        this.ikSolver.setEnabled(boneIndex, enabled)
    }

    for (const [boneIndex, enabled] of this.animationControlledIKBones) {
      if (this.currentAnimationIKStates.has(boneIndex))
        continue

      if (this.ikSolver.isEnabled(boneIndex) !== enabled)
        this.ikSolver.setEnabled(boneIndex, enabled)
      this.animationControlledIKBones.delete(boneIndex)
    }

    if (animationVisible !== undefined) {
      this.animationControlledVisible ??= this.mesh.visible
      this.mesh.visible = animationVisible
    }
    else if (this.animationControlledVisible !== undefined) {
      this.mesh.visible = this.animationControlledVisible
      this.animationControlledVisible = undefined
    }
  }

  public updateWithMixer(
    delta: number,
    mixer: AnimationMixer,
    options: MMDUpdateOptions = {},
  ) {
    this.beforeUpdate()
    mixer.update(delta)
    this.updateAnimation(mixer)
    this.update(delta, options)
  }

  /**
   * Steps physics at rest so hair and skirts settle before the first frame.
   *
   * Call it once after installing physics and before playing an animation.
   * It runs the full update (IK, grant and physics) so bones that follow
   * grants are in place while the bodies settle.
   */
  public warmupPhysics(frames = 60) {
    if (!this.physics || frames <= 0)
      return

    if (this.physics.warmup) {
      this.beforeUpdate()
      this.beforePhysics()
      this.physics.warmup(frames)
      this.afterPhysics()
      return
    }

    for (let i = 0; i < frames; i++) {
      this.beforeUpdate()
      this.update(1 / 60)
    }
  }

  /** Projects the animated rotation of fixed-axis bones, before append transforms and IK build on it. */
  private applyAxisLimits() {
    const bones = this.mesh.skeleton.bones
    for (const limited of this.axisLimitedBones) {
      const rotation = bones[limited.index].quaternion
      limited.base.copy(rotation)
      projectOntoAxis(rotation, limited.axis)
    }
    this.axisLimitsApplied = true
  }

  private recordAxisLimitOutputs() {
    const bones = this.mesh.skeleton.bones
    for (const limited of this.axisLimitedBones)
      limited.output.copy(bones[limited.index].quaternion)
  }

  /** Without a mixer in between, bones still hold last frame's output; put the animated input back. */
  private restoreAxisLimitInputs() {
    if (!this.axisLimitsApplied)
      return

    const bones = this.mesh.skeleton.bones
    for (const limited of this.axisLimitedBones) {
      const rotation = bones[limited.index].quaternion
      if (rotation.equals(limited.output))
        rotation.copy(limited.base)
    }
  }

  private updateBones(afterPhysics: boolean, options: MMDUpdateOptions) {
    this.mesh.updateMatrixWorld(true)
    const physicsAffectsIK = options.physics !== false && this.physics?.affectsIK === true
    for (const boneIndex of this.boneOrder) {
      const flag = this.pmx.bones[boneIndex].flag
      if (((flag & PmxObject.Bone.Flag.TransformAfterPhysics) !== 0) !== afterPhysics)
        continue
      if (options.grant !== false)
        this.grantSolver.updateBone(boneIndex)
      if (options.ik !== false)
        this.ikSolver.updateBone(boneIndex, physicsAffectsIK)
    }
    this.mesh.updateMatrixWorld(true)
  }
}
