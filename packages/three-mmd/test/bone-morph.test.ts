import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import {
  AnimationClip,
  AnimationMixer,
  Bone,
  BufferGeometry,
  MeshBasicMaterial,
  Quaternion,
  QuaternionKeyframeTrack,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three'
import { describe, expect, it } from 'vitest'

import { MMD } from '../src'
import { postParseProcessing } from '../src/utils/post-parse'

const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)

const boneMorph = (name: string, bone: number): PmxObject.Morph.BoneMorph => ({
  category: PmxObject.Morph.Category.Other,
  englishName: name,
  indices: Int32Array.of(bone),
  name,
  positions: Float32Array.of(1, 2, 3),
  rotations: Float32Array.of(turn.x, turn.y, turn.z, turn.w),
  type: PmxObject.Morph.Type.BoneMorph,
})

const groupMorph = (name: string, indices: number[], ratios: number[]): PmxObject.Morph.GroupMorph => ({
  category: PmxObject.Morph.Category.Other,
  englishName: name,
  indices: Int32Array.from(indices),
  name,
  ratios: Float32Array.from(ratios),
  type: PmxObject.Morph.Type.GroupMorph,
})

const createMmd = () => {
  const bone = new Bone()
  bone.name = 'bone'
  const mesh = new SkinnedMesh(new BufferGeometry(), new MeshBasicMaterial())
  mesh.add(bone)
  mesh.bind(new Skeleton([bone]))
  mesh.morphTargetInfluences = [0, 0]

  const pmx = {
    bones: [{
      appendTransform: undefined,
      axisLimit: undefined,
      englishName: 'bone',
      externalParentTransform: undefined,
      flag: 0,
      ik: undefined,
      localVector: undefined,
      name: 'bone',
      parentBoneIndex: -1,
      position: [0, 0, 0],
      tailPosition: -1,
      transformOrder: 0,
    }],
    joints: [],
    morphs: [boneMorph('morph', 0), groupMorph('group', [0], [0.5])],
    rigidBodies: [],
  } as Partial<PmxObject> as PmxObject

  return { bone, mmd: new MMD(pmx, mesh), weights: mesh.morphTargetInfluences }
}

describe('bone morphs', () => {
  it('adds the translation and applies the rotation before the animated one', () => {
    const { bone, mmd, weights } = createMmd()
    const animated = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
    bone.quaternion.copy(animated)
    weights[0] = 1

    mmd.update(1 / 60)

    expect(bone.position.toArray()).toEqual([1, 2, 3])
    expect(bone.quaternion.angleTo(turn.clone().multiply(animated))).toBeCloseTo(0)
  })

  it('scales the offsets by the weight, including through group morphs', () => {
    const { bone, mmd, weights } = createMmd()
    weights[0] = 0.5
    weights[1] = 1

    mmd.update(1 / 60)

    expect(bone.position.x).toBeCloseTo(1)
    expect(bone.quaternion.angleTo(new Quaternion())).toBeCloseTo(Math.PI / 2)
  })

  it('does not accumulate when update() runs without a mixer', () => {
    const { bone, mmd, weights } = createMmd()
    weights[0] = 1

    mmd.update(1 / 60)
    mmd.update(1 / 60)
    expect(bone.position.toArray()).toEqual([1, 2, 3])

    weights[0] = 0
    mmd.update(1 / 60)
    expect(bone.position.toArray()).toEqual([0, 0, 0])
    expect(bone.quaternion.angleTo(new Quaternion())).toBeCloseTo(0)
  })

  it('keeps a pose written by the app over the previous output', () => {
    const { bone, mmd, weights } = createMmd()
    weights[0] = 1
    mmd.update(1 / 60)

    bone.position.set(5, 0, 0)
    mmd.update(1 / 60)

    expect(bone.position.toArray()).toEqual([6, 2, 3])
  })

  it('applies on top of the mixer pose every frame', () => {
    const { bone, mmd, weights } = createMmd()
    const mixer = new AnimationMixer(mmd.mesh)
    mixer.clipAction(new AnimationClip('idle', 1, [
      new QuaternionKeyframeTrack('bone.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    ])).play()
    weights[0] = 1

    mmd.updateWithMixer(1 / 60, mixer)
    mmd.updateWithMixer(1 / 60, mixer)

    expect(bone.position.toArray()).toEqual([1, 2, 3])
    expect(bone.quaternion.angleTo(turn)).toBeCloseTo(0)
  })

  it('mirrors bone morph offsets into right-handed coordinates', () => {
    const pmx = {
      bones: [],
      indices: new Uint8Array(),
      morphs: [boneMorph('morph', 0)],
      vertices: [],
    } as Partial<PmxObject> as PmxObject

    postParseProcessing(pmx)
    const morph = pmx.morphs[0] as PmxObject.Morph.BoneMorph

    expect(Array.from(morph.positions)).toEqual([1, 2, -3])
    expect(morph.rotations[0]).toBeCloseTo(-turn.x)
    expect(morph.rotations[1]).toBeCloseTo(-turn.y)
    expect(morph.rotations[2]).toBeCloseTo(turn.z)
    expect(morph.rotations[3]).toBeCloseTo(turn.w)
  })
})
