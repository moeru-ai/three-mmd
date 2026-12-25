import type { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import type { SkinnedMesh } from 'three'

import { PmxObject as Pmx } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import { Quaternion, Vector3 } from 'three'

interface AppliedPose {
  basePosition: Vector3
  baseRotation: Quaternion
  outputPosition: Vector3
  outputRotation: Quaternion
}

interface Contribution {
  morph: PmxObject.Morph.BoneMorph
  /** Index of the PMX morph whose weight drives it, and the group ratio it passes through. */
  ratio: number
  source: number
}

/**
 * Evaluates PMX bone morphs from `mesh.morphTargetInfluences`, including
 * through group morphs. As in MMD and babylon-mmd, the morph translation is
 * added to the animated position and the morph rotation is applied before the
 * animated rotation, ahead of append transforms, IK and physics.
 */
export class MMDBoneMorphs {
  private readonly appliedPoses = new Map<number, AppliedPose>()
  private readonly contributions: Contribution[] = []
  private readonly mesh: SkinnedMesh
  private readonly offsets = new Map<number, { position: Vector3, rotation: Quaternion }>()
  private readonly rotation = new Quaternion()
  private readonly translation = new Vector3()
  private readonly weighted = new Quaternion()

  constructor(pmx: PmxObject, mesh: SkinnedMesh) {
    this.mesh = mesh
    const morphIndexMap = mesh.geometry?.userData?.mmdMorphIndexMap as number[] | undefined
    const resolve = (pmxIndex: number): number => morphIndexMap?.[pmxIndex] ?? pmxIndex
    pmx.morphs.forEach((morph, index) => {
      if (morph.type === Pmx.Morph.Type.BoneMorph) {
        this.contributions.push({ morph, ratio: 1, source: resolve(index) })
      }
      else if (morph.type === Pmx.Morph.Type.GroupMorph) {
        morph.indices.forEach((child, position) => {
          const target = pmx.morphs[child]
          if (target?.type === Pmx.Morph.Type.BoneMorph)
            this.contributions.push({ morph: target, ratio: morph.ratios[position], source: resolve(index) })
        })
      }
    })

    const boneCount = mesh.skeleton.bones.length
    for (const { morph } of this.contributions) {
      for (const bone of morph.indices) {
        if (bone >= 0 && bone < boneCount && !this.offsets.has(bone))
          this.offsets.set(bone, { position: new Vector3(), rotation: new Quaternion() })
      }
    }
  }

  /** Adds the weighted morph offsets to the current pose. */
  public apply(): void {
    const weights = this.mesh.morphTargetInfluences
    if (this.offsets.size === 0 || weights === undefined)
      return

    for (const offset of this.offsets.values()) {
      offset.position.set(0, 0, 0)
      offset.rotation.identity()
    }

    let active = false
    for (const { morph, ratio, source } of this.contributions) {
      const weight = (weights[source] ?? 0) * ratio
      if (weight === 0 || !Number.isFinite(weight))
        continue
      active = true
      for (let i = 0; i < morph.indices.length; i++) {
        const offset = this.offsets.get(morph.indices[i])
        if (offset === undefined)
          continue
        offset.position.add(this.translation.fromArray(morph.positions, i * 3).multiplyScalar(weight))
        this.rotation.fromArray(morph.rotations, i * 4).normalize()
        offset.rotation.multiply(this.weighted.identity().slerp(this.rotation, weight))
      }
    }

    const bones = this.mesh.skeleton.bones
    for (const [index, offset] of this.offsets) {
      const bone = bones[index]
      const pose = this.appliedPoses.get(index) ?? {
        basePosition: new Vector3(),
        baseRotation: new Quaternion(),
        outputPosition: new Vector3(),
        outputRotation: new Quaternion(),
      }
      pose.basePosition.copy(bone.position)
      pose.baseRotation.copy(bone.quaternion)
      this.appliedPoses.set(index, pose)
      if (!active)
        continue
      bone.position.add(offset.position)
      bone.quaternion.premultiply(offset.rotation)
    }
  }

  /** Records the final output after all bone transforms and physics have run. */
  public endFrame(): void {
    const bones = this.mesh.skeleton.bones
    for (const [index, pose] of this.appliedPoses) {
      pose.outputPosition.copy(bones[index].position)
      pose.outputRotation.copy(bones[index].quaternion)
    }
  }

  /** Discards frame state when an explicit animation pose replaces the output. */
  public reset(): void {
    this.appliedPoses.clear()
  }

  /** Without a mixer in between, bones still hold last frame's output; put the pre-morph input back. */
  public restore(): void {
    const bones = this.mesh.skeleton.bones
    for (const [index, pose] of this.appliedPoses) {
      const bone = bones[index]
      if (bone.position.equals(pose.outputPosition))
        bone.position.copy(pose.basePosition)
      if (bone.quaternion.equals(pose.outputRotation))
        bone.quaternion.copy(pose.baseRotation)
    }
    this.appliedPoses.clear()
  }
}
