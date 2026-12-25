import type { PmxObject as PmxObjectType } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import type { MeshDepthMaterial, MeshDistanceMaterial } from 'three'

import type { MMDMaterialParameters } from '../src/materials/types'

import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import { Bone, BufferGeometry, Color, CustomBlending, DoubleSide, Float32BufferAttribute, FrontSide, NormalBlending, ShaderLib, Skeleton, SkinnedMesh, Texture } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { MMDMaterialPlugin } from '../src/loaders/loader-plugin'
import { installMMDMaterialBindings } from '../src/materials/bindings'
import { applyMMDMaterialMorph, createMMDMaterialEvaluatedState } from '../src/materials/morph'
import { MMDMaterialMorphs } from '../src/materials/morph-controller'
import { MMDPhysicalMaterial } from '../src/materials/physical/mmd-physical-material'
import { setSdefEnabled } from '../src/materials/sdef'
import { MMDToonNodeMaterial } from '../src/materials/toon-node/mmd-toon-node-material'
import { MMDToonMaterial } from '../src/materials/toon/mmd-toon-material'
import { buildGeometry } from '../src/utils/build-geometry'
import { mapPmxToOutlineParameters } from '../src/utils/build-material'
import { checkImageTransparency } from '../src/utils/build-material/utils'

const parameters = (): MMDMaterialParameters => ({
  ambient: new Color(0.1, 0.2, 0.3),
  color: new Color(0.4, 0.5, 0.6),
  name: 'test material',
  shininess: 16,
  side: DoubleSide,
  specular: new Color(0.2, 0.3, 0.4),
  sphereBlendMode: 'multiply',
  sphereMap: new Texture(),
  toonMap: new Texture(),
})

const skinnedMesh = (materials: MMDToonMaterial[]): SkinnedMesh => {
  const mesh = new SkinnedMesh(new BufferGeometry(), materials)
  const bone = new Bone()
  mesh.add(bone)
  mesh.bind(new Skeleton([bone]))
  return mesh
}

interface OutlineParametersForTest {
  alpha: number
  color: number[]
  thickness: number
  visible: boolean
}

const outlineOf = (material: { userData: Record<string, unknown> }): OutlineParametersForTest =>
  material.userData.outlineParameters as OutlineParametersForTest

const expectOutline = (material: { userData: Record<string, unknown> }, alpha: number, color: [number, number, number], thickness: number, visible: boolean) => {
  const outline = outlineOf(material)
  expect(outline.alpha).toBeCloseTo(alpha)
  expect(outline.color[0]).toBeCloseTo(color[0])
  expect(outline.color[1]).toBeCloseTo(color[1])
  expect(outline.color[2]).toBeCloseTo(color[2])
  expect(outline.thickness).toBeCloseTo(thickness)
  expect(outline.visible).toBe(visible)
}

describe('mmd material backends', () => {
  it('extends the native Phong material and takes its parameters', () => {
    const toon = new MMDToonMaterial(parameters())

    expect(toon.isMeshPhongMaterial).toBe(true)
    expect(toon.name).toBe('test material')
    expect(toon.color.toArray()).toEqual(new Color(0.4, 0.5, 0.6).toArray())
    expect(toon.ambient.toArray()).toEqual(new Color(0.1, 0.2, 0.3).toArray())
    expect(toon.side).toBe(DoubleSide)
  })

  it('keeps the native material type so WebGLRenderer can find its shader', () => {
    expect(new MMDToonMaterial().type).toBe('MeshPhongMaterial')
    expect(new MMDPhysicalMaterial().type).toBe('MeshPhysicalMaterial')
  })

  it('does not pass undefined parameters to Three material constructors', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const material = new MMDToonMaterial(parameters())

    expect(material).toBeInstanceOf(MMDToonMaterial)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('lets each backend own its renderer blending defaults', () => {
    const toon = new MMDToonMaterial(parameters())
    const physical = new MMDPhysicalMaterial(parameters())

    expect(toon.blending).toBe(CustomBlending)
    expect(physical.blending).toBe(NormalBlending)
  })

  it('clones and copies the MMD properties', () => {
    const source = new MMDToonMaterial(parameters())
    source.textureAlphaMode = 'blend'
    source.updateAlpha()
    const target = new MMDToonMaterial()

    const clone = source.clone()
    target.copy(source)

    for (const material of [clone, target]) {
      expect(material).not.toBe(source)
      expect(material.ambient).not.toBe(source.ambient)
      expect(material.ambient.toArray()).toEqual(source.ambient.toArray())
      expect(material.toonMap).toBe(source.toonMap)
      expect(material.sphereMap).toBe(source.sphereMap)
      expect(material.sphereBlendMode).toBe('multiply')
      expect(material.defines?.MMD_SPHERE_BLEND_MODE).toBe(1)
      expect(material.transparent).toBe(true)
    }
  })

  it('invalidates the Toon shader after copy changes the SDEF define', () => {
    const source = new MMDToonMaterial(parameters())
    const target = new MMDToonMaterial(parameters())
    setSdefEnabled(target, false)
    const version = target.version

    target.copy(source)

    expect(target.defines?.MMD_USE_SDEF).toBe(1)
    expect(target.version).toBeGreaterThan(version)
  })

  it('selects a material class through MMDMaterialPlugin', () => {
    const plugin = new MMDMaterialPlugin({ manager: {} as never, resourcePath: '' }, { materialType: MMDToonMaterial })
    expect(plugin.name).toBe('MMDMaterialPlugin')
    expect(plugin.materialType).toBe(MMDToonMaterial)
  })

  it('selects the opt-in Physical backend through MMDMaterialPlugin', () => {
    const plugin = new MMDMaterialPlugin({ manager: {} as never, resourcePath: '' }, { materialType: MMDPhysicalMaterial })

    expect(plugin.materialType).toBe(MMDPhysicalMaterial)
  })

  it('uses Three gradient-map coordinates for the PMX toon ramp', () => {
    const material = new MMDToonMaterial(parameters())
    const shader = {
      fragmentShader: ShaderLib.phong.fragmentShader,
      uniforms: {},
      vertexShader: ShaderLib.phong.vertexShader,
    }

    material.onBeforeCompile(shader as never, {} as never)

    expect(shader.fragmentShader).toContain('dotNL * 0.5 + 0.5')
    expect(shader.fragmentShader).toContain('irradiance * BRDF_BlinnPhong')
    expect(shader.fragmentShader).not.toContain('#include <lights_fragment_maps>')
    expect(shader.fragmentShader).not.toContain('#include <envmap_fragment>')
  })

  it('compiles sphere blending as a static shader variant', () => {
    const withSphere = new MMDToonMaterial(parameters())
    const withoutSphere = new MMDToonMaterial({ ...parameters(), sphereBlendMode: null, sphereMap: null })

    expect(withSphere.defines?.MMD_SPHERE_BLEND_MODE).toBe(1)
    expect(withoutSphere.defines?.MMD_SPHERE_BLEND_MODE).toBe(0)
  })

  it('evaluates multiply and additive material morph values', () => {
    const state = createMMDMaterialEvaluatedState(new MMDToonMaterial(parameters()))
    const multiply = {
      ambient: [2, 2, 2],
      diffuse: [2, 2, 2, 0.5],
      edgeColor: [1, 1, 1, 1],
      edgeSize: 1,
      shininess: 2,
      specular: [2, 2, 2],
      sphereTextureColor: [1, 1, 1, 1],
      textureColor: [1, 1, 1, 1],
      toonTextureColor: [1, 1, 1, 1],
      type: 0,
    } as unknown as PmxObject.Morph.MaterialMorph['elements'][number]
    const add = {
      ambient: [0, 0, 0],
      diffuse: [0.1, 0.2, 0.3, -0.25],
      edgeColor: [0, 0, 0, 0],
      edgeSize: 0,
      shininess: 0,
      specular: [0, 0, 0],
      sphereTextureColor: [0, 0, 0, 0],
      textureColor: [0.1, 0, 0, 0],
      toonTextureColor: [0, 0, 0, 0],
      type: 1,
    } as unknown as PmxObject.Morph.MaterialMorph['elements'][number]

    applyMMDMaterialMorph(state, multiply, 0.5)
    applyMMDMaterialMorph(state, add, 1)

    expect(state.diffuse.toArray()).toEqual(expect.arrayContaining([expect.closeTo(0.7), 0.95, 1.2]))
    expect(state.opacity).toBeCloseTo(0.5)
    expect(state.textureAdditiveColor.x).toBeCloseTo(0.1)
  })

  it('evaluates edge morphs against the base outline parameters', () => {
    const material = new MMDToonMaterial(parameters())
    material.userData.outlineParameters = {
      alpha: 0.5,
      color: [0.1, 0.2, 0.3],
      thickness: 1.5 / 300,
      visible: true,
    }
    const state = createMMDMaterialEvaluatedState(material)

    expect(state.edgeColor.toArray()).toEqual([0.1, 0.2, 0.3, 0.5])
    expect(state.edgeSize).toBeCloseTo(1.5)
    expect(state.edgeVisible).toBe(true)

    applyMMDMaterialMorph(state, {
      ambient: [1, 1, 1],
      diffuse: [1, 1, 1, 1],
      edgeColor: [2, 2, 2, 0.5],
      edgeSize: 2,
      shininess: 1,
      specular: [1, 1, 1],
      sphereTextureColor: [1, 1, 1, 1],
      textureColor: [1, 1, 1, 1],
      toonTextureColor: [1, 1, 1, 1],
      type: 0,
    } as unknown as PmxObject.Morph.MaterialMorph['elements'][number], 0.5)
    material.applyMMDMaterialState(state)

    expect(state.edgeColor.toArray()).toEqual(expect.arrayContaining([
      expect.closeTo(0.15),
      expect.closeTo(0.3),
      expect.closeTo(0.45),
      expect.closeTo(0.375),
    ]))
    expect(state.edgeSize).toBeCloseTo(2.25)
    expectOutline(material, 0.375, [0.15, 0.3, 0.45], 2.25 / 300, true)
  })

  it('adds edge morph values and hides the outline at zero size', () => {
    const material = new MMDToonMaterial(parameters())
    material.userData.outlineParameters = {
      alpha: 0.5,
      color: [0.1, 0.2, 0.3],
      thickness: 1.5 / 300,
      visible: true,
    }
    const state = createMMDMaterialEvaluatedState(material)
    const add = (edgeColor: number[], edgeSize: number) => ({
      ambient: [0, 0, 0],
      diffuse: [0, 0, 0, 0],
      edgeColor,
      edgeSize,
      shininess: 0,
      specular: [0, 0, 0],
      sphereTextureColor: [0, 0, 0, 0],
      textureColor: [0, 0, 0, 0],
      toonTextureColor: [0, 0, 0, 0],
      type: 1,
    } as unknown as PmxObject.Morph.MaterialMorph['elements'][number])

    applyMMDMaterialMorph(state, add([0.1, 0, 0, 0.25], 0.5), 1)
    material.applyMMDMaterialState(state)
    expectOutline(material, 0.75, [0.2, 0.2, 0.3], 2 / 300, true)

    applyMMDMaterialMorph(state, add([0, 0, 0, 0], -2), 1)
    material.applyMMDMaterialState(state)
    expect(outlineOf(material).visible).toBe(false)
    expect(outlineOf(material).thickness).toBeCloseTo(0)
  })

  it.each([
    ['toon', () => new MMDToonMaterial(parameters())],
    ['toon node', () => new MMDToonNodeMaterial(parameters())],
    ['physical', () => new MMDPhysicalMaterial(parameters())],
  ] as const)('updates outline parameters on the %s material and leaves absent parameters alone', (_name, create) => {
    const material = create()
    material.userData.outlineParameters = {
      alpha: 1,
      color: [1, 0, 0],
      thickness: 1.5 / 300,
      visible: true,
    }
    const state = createMMDMaterialEvaluatedState(material)
    applyMMDMaterialMorph(state, {
      ambient: [1, 1, 1],
      diffuse: [1, 1, 1, 1],
      edgeColor: [0, 2, 2, 0.5],
      edgeSize: 2,
      shininess: 1,
      specular: [1, 1, 1],
      sphereTextureColor: [1, 1, 1, 1],
      textureColor: [1, 1, 1, 1],
      toonTextureColor: [1, 1, 1, 1],
      type: 0,
    } as unknown as PmxObject.Morph.MaterialMorph['elements'][number], 1)
    material.applyMMDMaterialState(state)

    expectOutline(material, 0.5, [0, 0, 0], 3 / 300, true)

    const bare = create()
    bare.applyMMDMaterialState(state)
    expect(bare.userData.outlineParameters).toBeUndefined()
  })
})

describe('mmd toon bindings', () => {
  it('does not create a material outline mesh', () => {
    const material = new MMDToonMaterial(parameters())
    const mesh = skinnedMesh([material])
    installMMDMaterialBindings(mesh)

    expect(mesh.children.some(child => child.name.endsWith(':mmd-outline'))).toBe(false)
  })

  it('installs custom SDEF shadows only when the mesh has SDEF vertices', () => {
    const material = new MMDToonMaterial(parameters())
    const mesh = skinnedMesh([material])
    mesh.geometry.setAttribute('mmdSdefMask', new Float32BufferAttribute([0], 1))

    installMMDMaterialBindings(mesh)

    expect(mesh.customDepthMaterial).toBeUndefined()
    expect(mesh.customDistanceMaterial).toBeUndefined()

    const sdefMesh = skinnedMesh([new MMDToonMaterial(parameters())])
    sdefMesh.geometry.setAttribute('mmdSdefMask', new Float32BufferAttribute([1], 1))
    installMMDMaterialBindings(sdefMesh)

    expect(sdefMesh.customDepthMaterial).toBeDefined()
    expect(sdefMesh.customDistanceMaterial).toBeDefined()
  })

  it('installs the same SDEF surface and shadow binding for Physical materials', () => {
    const material = new MMDPhysicalMaterial(parameters())
    const mesh = new SkinnedMesh(new BufferGeometry(), [material])
    const bone = new Bone()
    mesh.add(bone)
    mesh.bind(new Skeleton([bone]))
    mesh.geometry.setAttribute('mmdSdefMask', new Float32BufferAttribute([1], 1))

    installMMDMaterialBindings(mesh)

    expect(material.defines?.MMD_USE_SDEF).toBe(1)
    expect(mesh.customDepthMaterial).toBeDefined()
    expect(mesh.customDistanceMaterial).toBeDefined()
  })

  it('disables the SDEF shader variant for meshes without SDEF vertices', () => {
    const material = new MMDToonMaterial(parameters())
    const mesh = skinnedMesh([material])

    installMMDMaterialBindings(mesh)

    expect(material.defines?.MMD_USE_SDEF).toBe(0)
  })

  it('selects a distinct shadow program variant for each material group', () => {
    const first = new MMDToonMaterial({ ...parameters(), map: new Texture(), textureAlphaMode: 'cutout' })
    const second = new MMDToonMaterial({ ...parameters(), map: new Texture(), textureAlphaMode: 'cutout' })
    const mesh = skinnedMesh([first, second])
    mesh.geometry.setAttribute('mmdSdefMask', new Float32BufferAttribute([1], 1))
    installMMDMaterialBindings(mesh)

    const depth = mesh.customDepthMaterial as MeshDepthMaterial
    const distance = mesh.customDistanceMaterial as MeshDistanceMaterial
    const initialDepthVersion = depth.version
    const initialDistanceVersion = distance.version

    mesh.onBeforeShadow({} as never, {} as never, {} as never, {} as never, mesh.geometry, depth, { materialIndex: 0 } as never)
    expect(depth.customProgramCacheKey()).toContain(first.uuid)
    expect(depth.version).toBe(initialDepthVersion + 1)

    mesh.onBeforeShadow({} as never, {} as never, {} as never, {} as never, mesh.geometry, depth, { materialIndex: 1 } as never)
    expect(depth.customProgramCacheKey()).toContain(second.uuid)
    expect(depth.version).toBe(initialDepthVersion + 2)

    mesh.onBeforeShadow({} as never, {} as never, {} as never, {} as never, mesh.geometry, distance, { materialIndex: 1 } as never)
    expect(distance.customProgramCacheKey()).toContain(second.uuid)
    expect(distance.version).toBe(initialDistanceVersion + 1)
  })

  it('selects Physical shadow variants from each group alpha surface', () => {
    const firstMap = new Texture()
    const secondMap = new Texture()
    const first = new MMDPhysicalMaterial({ ...parameters(), map: firstMap, side: FrontSide })
    const second = new MMDPhysicalMaterial({ ...parameters(), map: secondMap, side: DoubleSide })
    first.alphaTest = 0.3
    second.alphaTest = 0.8
    const mesh = new SkinnedMesh(new BufferGeometry(), [first, second])
    const bone = new Bone()
    mesh.add(bone)
    mesh.bind(new Skeleton([bone]))
    mesh.geometry.setAttribute('mmdSdefMask', new Float32BufferAttribute([1], 1))
    installMMDMaterialBindings(mesh)

    const depth = mesh.customDepthMaterial as MeshDepthMaterial
    const distance = mesh.customDistanceMaterial as MeshDistanceMaterial

    mesh.onBeforeShadow({} as never, {} as never, {} as never, {} as never, mesh.geometry, depth, { materialIndex: 0 } as never)
    expect(depth.customProgramCacheKey()).toContain(first.uuid)
    expect(depth.customProgramCacheKey()).toContain(`map:${firstMap.uuid}`)
    expect(depth.customProgramCacheKey()).toContain('alpha-test:true')
    expect(depth.customProgramCacheKey()).toContain(`side:${String(FrontSide)}`)

    mesh.onBeforeShadow({} as never, {} as never, {} as never, {} as never, mesh.geometry, distance, { materialIndex: 1 } as never)
    expect(distance.customProgramCacheKey()).toContain(second.uuid)
    expect(distance.customProgramCacheKey()).toContain(`map:${secondMap.uuid}`)
    expect(distance.customProgramCacheKey()).toContain('alpha-test:true')
    expect(distance.customProgramCacheKey()).toContain(`side:${String(DoubleSide)}`)
  })
})

describe('sdef geometry layout', () => {
  it('precomputes PMX SDEF RW0/RW1 for the shader', () => {
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type
    const pmx = {
      bones: [],
      displayFrames: [],
      header: { additionalVec4Count: 0, boneIndexSize: 4, comment: '', encoding: 1, englishComment: '', englishModelName: '', materialIndexSize: 4, modelName: '', morphIndexSize: 4, signature: 'PMX', textureIndexSize: 4, version: 2, vertexIndexSize: 4 },
      indices: new Uint8Array(),
      joints: [],
      materials: [],
      morphs: [],
      rigidBodies: [],
      softBodies: [],
      textures: [],
      vertices: [{ additionalVec4: [], boneWeight: { boneIndices: [0, 1], boneWeights: { boneWeight0: 0.25, c: [1, 2, 3], r0: [4, 5, 6], r1: [7, 8, 9] } }, edgeScale: 1, normal: [0, 1, 0], position: [0, 0, 0], uv: [0, 0], weightType: 3 }],
    } as unknown as PmxObjectType

    const geometry = buildGeometry(pmx)
    expect(Array.from(geometry.getAttribute('mmdSdefMask').array)).toEqual([1])
    expect(Array.from(geometry.getAttribute('mmdSdefC').array)).toEqual([1, 2, 3])
    expect(Array.from(geometry.getAttribute('mmdSdefRW0').array)).toEqual([-0.125, 0.875, 1.875])
    expect(Array.from(geometry.getAttribute('mmdSdefRW1').array)).toEqual([1.375, 2.375, 3.375])
  })
})

describe('pmx outline parameters', () => {
  it('maps PMX edge settings to Three OutlineEffect parameters', () => {
    const material = {
      edgeColor: [0.1, 0.2, 0.3, 0.5],
      edgeSize: 1.5,
      flag: PmxObject.Material.Flag.EnabledToonEdge,
    } as PmxObject.Material

    expect(mapPmxToOutlineParameters(material)).toEqual({
      alpha: 0.5,
      color: [0.1, 0.2, 0.3],
      thickness: 0.005,
      visible: true,
    })
  })

  it('hides the outline without the edge flag or with zero size', () => {
    const base = { edgeColor: [0, 0, 0, 1] } as PmxObject.Material

    expect(mapPmxToOutlineParameters({ ...base, edgeSize: 1, flag: 0 }).visible).toBe(false)
    expect(mapPmxToOutlineParameters({
      ...base,
      edgeSize: 0,
      flag: PmxObject.Material.Flag.EnabledToonEdge,
    }).visible).toBe(false)
  })
})

describe('material morph runtime', () => {
  const build = (weights: number[]) => {
    const material = new MMDToonMaterial({ color: 0xFFFFFF, opacity: 1 })
    const element = (type: number, diffuse: number[], index = 0) => ({
      ambient: [0, 0, 0],
      diffuse,
      edgeColor: type === 0 ? [1, 1, 1, 1] : [0, 0, 0, 0],
      edgeSize: type === 0 ? 1 : 0,
      index,
      shininess: 0,
      specular: [0, 0, 0],
      sphereTextureColor: [0, 0, 0, 0],
      textureColor: [0, 0, 0, 0],
      toonTextureColor: [0, 0, 0, 0],
      type,
    })
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type
    const pmx = {
      materials: [{}],
      morphs: [
        { elements: [element(0, [0.5, 0.5, 0.5, 1])], name: 'dim', type: PmxObject.Morph.Type.MaterialMorph },
        { indices: [0], name: 'group', ratios: [0.5], type: PmxObject.Morph.Type.GroupMorph },
      ],
    } as unknown as PmxObjectType
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type
    const mesh = { material: [material], morphTargetInfluences: weights } as unknown as SkinnedMesh
    return { material, mesh, morphs: new MMDMaterialMorphs(pmx, mesh) }
  }

  it('applies, drives through groups, and restores the base', () => {
    const { material, mesh, morphs } = build([0, 0])
    morphs.update()
    expect(material.color.r).toBeCloseTo(1)

    mesh.morphTargetInfluences![0] = 1
    morphs.update()
    expect(material.color.r).toBeCloseTo(0.5)

    mesh.morphTargetInfluences![0] = 0
    mesh.morphTargetInfluences![1] = 1
    morphs.update()
    expect(material.color.r).toBeCloseTo(0.75)

    mesh.morphTargetInfluences![1] = 0
    morphs.update()
    expect(material.color.r).toBeCloseTo(1)
  })

  it('drives outline parameters through edge morphs and restores the base', () => {
    const material = new MMDToonMaterial({ color: 0xFFFFFF, opacity: 1 })
    material.userData.outlineParameters = {
      alpha: 1,
      color: [1, 0, 0],
      thickness: 1.5 / 300,
      visible: true,
    }
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type
    const pmx = {
      materials: [{}],
      morphs: [{
        elements: [{
          ambient: [1, 1, 1],
          diffuse: [1, 1, 1, 1],
          edgeColor: [0, 2, 2, 0.5],
          edgeSize: 2,
          index: 0,
          shininess: 1,
          specular: [1, 1, 1],
          sphereTextureColor: [1, 1, 1, 1],
          textureColor: [1, 1, 1, 1],
          toonTextureColor: [1, 1, 1, 1],
          type: 0,
        }],
        name: 'edge',
        type: PmxObject.Morph.Type.MaterialMorph,
      }],
    } as unknown as PmxObjectType
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type
    const mesh = { material: [material], morphTargetInfluences: [0] } as unknown as SkinnedMesh
    const morphs = new MMDMaterialMorphs(pmx, mesh)

    morphs.update()
    mesh.morphTargetInfluences![0] = 1
    morphs.update()
    expectOutline(material, 0.5, [0, 0, 0], 3 / 300, true)

    mesh.morphTargetInfluences![0] = 0
    morphs.update()
    expectOutline(material, 1, [1, 0, 0], 1.5 / 300, true)
  })

  it('shows the outline on additive edgeSize morph when EnabledToonEdge is set with zero base size and mutates in place', () => {
    const material = new MMDToonMaterial({ color: 0xFFFFFF, opacity: 1 })
    const outline = {
      alpha: 1,
      color: [0, 0, 0] as [number, number, number],
      keepAlive: true,
      thickness: 0,
      visible: false,
    }
    material.userData.outlineParameters = outline
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type
    const pmx = {
      materials: [{ flag: PmxObject.Material.Flag.EnabledToonEdge }],
      morphs: [{
        elements: [{
          ambient: [0, 0, 0],
          diffuse: [0, 0, 0, 0],
          edgeColor: [0, 0, 0, 0],
          edgeSize: 2,
          index: 0,
          shininess: 0,
          specular: [0, 0, 0],
          sphereTextureColor: [0, 0, 0, 0],
          textureColor: [0, 0, 0, 0],
          toonTextureColor: [0, 0, 0, 0],
          type: 1,
        }],
        name: 'grow-edge',
        type: PmxObject.Morph.Type.MaterialMorph,
      }],
    } as unknown as PmxObjectType
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type
    const mesh = { material: [material], morphTargetInfluences: [1] } as unknown as SkinnedMesh
    const morphs = new MMDMaterialMorphs(pmx, mesh)

    morphs.update()
    expect(material.userData.outlineParameters).toBe(outline)
    expect((material.userData.outlineParameters as { keepAlive?: boolean }).keepAlive).toBe(true)
    expectOutline(material, 1, [0, 0, 0], 2 / 300, true)
  })
})

describe('cached texture transparency check', () => {
  it('evaluates alpha mode immediately when a cached texture has already finished loading', () => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2))
    geometry.setIndex([0, 1, 2])
    geometry.addGroup(0, 3, 0)

    const texture = new Texture({
      data: new Uint8ClampedArray([
        255,
        255,
        255,
        0,
        255,
        255,
        255,
        0,
        255,
        255,
        255,
        0,
        255,
        255,
        255,
        0,
      ]),
      height: 2,
      width: 2,
    })

    const onAlphaMode = vi.fn()
    checkImageTransparency(texture, geometry, 0, onAlphaMode)

    expect(onAlphaMode).toHaveBeenCalledWith('cutout')
  })
})
