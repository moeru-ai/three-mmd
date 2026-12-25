import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import {
  BufferAttribute,
  BufferGeometry,
  MeshBasicMaterial,
  SkinnedMesh,
} from 'three'
import { describe, expect, it } from 'vitest'

import { MMDUvMorphs } from '../src/utils/uv-morphs'

const morphBase = (name: string) => ({
  category: PmxObject.Morph.Category.Other,
  englishName: name,
  name,
})

const uvMorph = (
  name: string,
  indices: number[],
  offsets: number[],
): PmxObject.Morph.UvMorph => ({
  ...morphBase(name),
  indices: Int32Array.from(indices),
  offsets: Float32Array.from(offsets),
  type: PmxObject.Morph.Type.UvMorph,
})

const groupMorph = (
  name: string,
  indices: number[],
  ratios: number[],
): PmxObject.Morph.GroupMorph => ({
  ...morphBase(name),
  indices: Int32Array.from(indices),
  ratios: Float32Array.from(ratios),
  type: PmxObject.Morph.Type.GroupMorph,
})

const createMesh = (morphs: PmxObject.Morph[], influenceMap?: number[]) => {
  const geometry = new BufferGeometry()
  // 3 vertices: (0.25, 0.5), (1, 1), (0, 0)
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0.25, 0.5, 1, 1, 0, 0]), 2))
  if (influenceMap !== undefined)
    geometry.userData.mmdMorphIndexMap = influenceMap
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
  mesh.morphTargetInfluences = Array.from<number>({ length: morphs.length }).fill(0)
  const pmx = { morphs } as Partial<PmxObject> as PmxObject
  return { mesh, morphsController: new MMDUvMorphs(pmx, mesh) }
}

const uvsOf = (mesh: SkinnedMesh): number[] => Array.from((mesh.geometry.getAttribute('uv') as BufferAttribute).array)

const expectUvs = (mesh: SkinnedMesh, expected: number[]): void => {
  const actual = uvsOf(mesh)
  expect(actual).toHaveLength(expected.length)
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 6))
}

describe('mmdUvMorphs', () => {
  it('applies a UV morph and restores base UVs at weight 0', () => {
    const { mesh, morphsController } = createMesh([
      uvMorph('blush', [0, 2], [0.5, -0.25, 0, 0, 0.1, 0.2, 0, 0]),
    ])

    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.25, 0.5, 1, 1, 0, 0])

    mesh.morphTargetInfluences![0] = 1
    morphsController.update()
    expectUvs(mesh, [0.75, 0.25, 1, 1, 0.1, 0.2])

    mesh.morphTargetInfluences![0] = 0.5
    morphsController.update()
    expectUvs(mesh, [0.5, 0.375, 1, 1, 0.05, 0.1])

    mesh.morphTargetInfluences![0] = 0
    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.25, 0.5, 1, 1, 0, 0])
  })

  it('drives a UV morph through a group morph ratio', () => {
    const { mesh, morphsController } = createMesh([
      uvMorph('uv', [0], [0.4, 0.2, 0, 0]),
      groupMorph('group', [0], [0.5]),
    ])

    mesh.morphTargetInfluences![1] = 1
    morphsController.update()
    expectUvs(mesh, [0.45, 0.6, 1, 1, 0, 0])

    mesh.morphTargetInfluences![1] = 0
    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.25, 0.5, 1, 1, 0, 0])
  })

  it('accumulates overlapping UV morphs on the same vertex', () => {
    const { mesh, morphsController } = createMesh([
      uvMorph('a', [0], [0.5, 0, 0, 0]),
      uvMorph('b', [0], [0, 0.25, 0, 0]),
    ])

    mesh.morphTargetInfluences![0] = 1
    mesh.morphTargetInfluences![1] = 1
    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.75, 0.75, 1, 1, 0, 0])

    mesh.morphTargetInfluences![0] = 0
    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.25, 0.75, 1, 1, 0, 0])
  })

  it('does not bump the uv version when weights are unchanged', () => {
    const { mesh, morphsController } = createMesh([
      uvMorph('uv', [0], [0.5, 0.5, 0, 0]),
    ])
    const attribute = mesh.geometry.getAttribute('uv') as BufferAttribute

    morphsController.update()
    const version = attribute.version
    morphsController.update()
    expect(attribute.version).toBe(version)

    mesh.morphTargetInfluences![0] = 1
    morphsController.update()
    const bumped = attribute.version
    expect(bumped).toBeGreaterThan(version)

    morphsController.update()
    expect(attribute.version).toBe(bumped)
  })

  it('ignores out-of-bounds vertex indices', () => {
    const { mesh, morphsController } = createMesh([
      uvMorph('uv', [-1, 0, 99], [1, 1, 0, 0, 0.5, 0.5, 0, 0, 1, 1, 0, 0]),
    ])

    mesh.morphTargetInfluences![0] = 1
    expect(() => morphsController.update()).not.toThrow()
    expect(uvsOf(mesh)).toEqual([0.75, 1, 1, 1, 0, 0])
  })

  it('resolves weights through mmdMorphIndexMap', () => {
    // Group (pmx 1) would be influence 0 if a vertex morph took the GPU
    // slots first; here the map sends it to slot 2 instead.
    const { mesh, morphsController } = createMesh([
      uvMorph('uv', [1], [0.5, -0.5, 0, 0]),
      groupMorph('group', [0], [1]),
    ], [1, 2])
    mesh.morphTargetInfluences = [0, 0, 0]

    mesh.morphTargetInfluences[2] = 1
    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.25, 0.5, 1.5, 0.5, 0, 0])

    mesh.morphTargetInfluences[2] = 0
    mesh.morphTargetInfluences[1] = 1
    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.25, 0.5, 1.5, 0.5, 0, 0])
    mesh.morphTargetInfluences[1] = 0
    morphsController.update()
    expect(uvsOf(mesh)).toEqual([0.25, 0.5, 1, 1, 0, 0])
  })
})
