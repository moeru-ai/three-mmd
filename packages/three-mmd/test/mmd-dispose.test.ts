import type { PmxObject as PmxObjectType } from 'babylon-mmd/esm/Loader/Parser/pmxObject'

import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import { Bone, BufferGeometry, MeshDepthMaterial, Skeleton, SkinnedMesh, Texture } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { MMDToonMaterial } from '../src/materials/toon/mmd-toon-material'
import { MMD } from '../src/utils/mmd'

const createEmptyPmx = (): PmxObjectType => ({
  bones: [],
  displayFrames: [],
  header: {
    additionalVec4Count: 0,
    boneIndexSize: 4,
    comment: '',
    encoding: PmxObject.Header.Encoding.Utf8,
    englishComment: '',
    englishModelName: '',
    materialIndexSize: 4,
    modelName: 'dispose-test',
    morphIndexSize: 4,
    rigidBodyIndexSize: 4,
    signature: 'PMX',
    textureIndexSize: 4,
    version: 2,
    vertexIndexSize: 4,
  },
  indices: new Uint8Array(),
  joints: [],
  materials: [],
  morphs: [],
  rigidBodies: [],
  softBodies: [],
  textures: [],
  vertices: [],
})

describe('mmd dispose', () => {
  it('disposes physics, geometry, materials, and deduplicated textures once', () => {
    const geometry = new BufferGeometry()
    const sharedToon = new Texture()
    const diffuseA = new Texture()
    const sphereB = new Texture()

    const matA = new MMDToonMaterial({ map: diffuseA, toonMap: sharedToon })
    const matB = new MMDToonMaterial({ sphereBlendMode: 'add', sphereMap: sphereB, toonMap: sharedToon })

    const geometryDispose = vi.spyOn(geometry, 'dispose')
    const matADispose = vi.spyOn(matA, 'dispose')
    const matBDispose = vi.spyOn(matB, 'dispose')
    const sharedToonDispose = vi.spyOn(sharedToon, 'dispose')
    const diffuseADispose = vi.spyOn(diffuseA, 'dispose')
    const sphereBDispose = vi.spyOn(sphereB, 'dispose')

    const mesh = new SkinnedMesh(geometry, [matA, matB])
    const rootBone = new Bone()
    mesh.add(rootBone)
    mesh.bind(new Skeleton([rootBone]))

    const skeletonDispose = vi.spyOn(mesh.skeleton, 'dispose')
    mesh.customDepthMaterial = new MeshDepthMaterial()
    const depthDispose = vi.spyOn(mesh.customDepthMaterial, 'dispose')
    const mmd = new MMD(createEmptyPmx(), mesh)
    const physicsDispose = vi.fn()
    mmd.setPhysics(() => ({
      createHelper: <T>() => undefined as T,
      dispose: physicsDispose,
      update: () => {},
    }))

    mmd.dispose()
    // Second call must be a no-op.
    mmd.dispose()

    expect(physicsDispose).toHaveBeenCalledTimes(1)
    expect(geometryDispose).toHaveBeenCalledTimes(1)
    expect(skeletonDispose).toHaveBeenCalledTimes(1)
    expect(depthDispose).toHaveBeenCalledTimes(1)
    expect(matADispose).toHaveBeenCalledTimes(1)
    expect(matBDispose).toHaveBeenCalledTimes(1)
    expect(sharedToonDispose).toHaveBeenCalledTimes(1)
    expect(diffuseADispose).toHaveBeenCalledTimes(1)
    expect(sphereBDispose).toHaveBeenCalledTimes(1)
    expect(mmd.physics).toBeUndefined()
  })
})
