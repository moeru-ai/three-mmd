import type { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'

import { Bone, BufferGeometry, MeshBasicMaterial, Skeleton, SkinnedMesh } from 'three'
import { describe, expect, it } from 'vitest'

import { MMD } from '../src'

const createMmd = () => {
  const bone = new Bone()
  const mesh = new SkinnedMesh(new BufferGeometry(), new MeshBasicMaterial())
  mesh.add(bone)
  mesh.bind(new Skeleton([bone]))

  const pmx = {
    bones: [{
      flag: 0,
      name: 'bone',
      parentBoneIndex: -1,
      position: [0, 0, 0],
      transformOrder: 0,
    }],
    joints: [],
    morphs: [],
    rigidBodies: [],
  } as Partial<PmxObject> as PmxObject

  return new MMD(pmx, mesh)
}

describe('mMD.warmupPhysics', () => {
  it('steps physics at rest for 60 frames by default', () => {
    const mmd = createMmd()
    const deltas: number[] = []
    mmd.setPhysics(() => ({
      createHelper: <T>() => undefined as T,
      update: delta => deltas.push(delta),
    }))

    mmd.warmupPhysics()

    expect(deltas).toHaveLength(60)
    for (const delta of deltas)
      expect(delta).toBeCloseTo(1 / 60)
  })

  it('does nothing without physics', () => {
    expect(() => createMmd().warmupPhysics()).not.toThrow()
  })
})
