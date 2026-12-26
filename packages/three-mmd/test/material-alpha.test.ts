import type { MMDMaterialParameters } from '../src/materials/types'

import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import { BufferGeometry, Color, DoubleSide, FrontSide, LoadingManager, Texture, TextureLoader } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { MMDToonNodeMaterial } from '../src/materials/toon-node/mmd-toon-node-material'
import { MMDToonMaterial } from '../src/materials/toon/mmd-toon-material'
import { applyMorphTransparencyFix, buildMaterial, isPmxMaterialDoubleSided } from '../src/utils/build-material'
import { resolveMMDTextureAlphaMode } from '../src/utils/build-material/utils'

const texturedPmx = (): PmxObject => ({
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
    modelName: '',
    morphIndexSize: 4,
    rigidBodyIndexSize: 4,
    signature: 'PMX',
    textureIndexSize: 4,
    version: 2,
    vertexIndexSize: 4,
  },
  indices: new Uint8Array(),
  joints: [],
  materials: [{
    ambient: [0, 0, 0],
    comment: '',
    diffuse: [1, 1, 1, 1],
    edgeColor: [0, 0, 0, 1],
    edgeSize: 0,
    englishName: '',
    flag: 0,
    indexCount: 0,
    isSharedToonTexture: false,
    name: 'textured material',
    shininess: 16,
    specular: [0, 0, 0],
    sphereTextureIndex: 1,
    sphereTextureMode: PmxObject.Material.SphereTextureMode.Add,
    textureIndex: 0,
    toonTextureIndex: 2,
  }],
  morphs: [],
  rigidBodies: [],
  softBodies: [],
  textures: ['diffuse.png', 'sphere.png', 'toon.png'],
  vertices: [],
})

const parameters = (): MMDMaterialParameters => ({
  ambient: new Color(0.1, 0.2, 0.3),
  color: new Color(0.4, 0.5, 0.6),
  map: new Texture(),
  name: 'test material',
  shininess: 16,
  side: DoubleSide,
  specular: new Color(0.2, 0.3, 0.4),
  sphereBlendMode: 'add',
  sphereMap: new Texture(),
  toonMap: new Texture(),
})

describe('mmd material building', () => {
  it('passes PMX textures to both backends', () => {
    const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation((() => new Texture()) as never)
    const manager = new LoadingManager()

    try {
      for (const Material of [MMDToonMaterial, MMDToonNodeMaterial]) {
        const [material] = buildMaterial(texturedPmx(), new BufferGeometry(), '', manager, Material) as [MMDToonMaterial | MMDToonNodeMaterial]

        expect(material.map).toBeInstanceOf(Texture)
        expect(material.sphereMap).toBeInstanceOf(Texture)
        expect(material.toonMap).toBeInstanceOf(Texture)
      }
    }
    finally {
      load.mockRestore()
    }
  })

  it('matches Babylon alpha evaluation for cutout and blended texture samples', () => {
    expect(resolveMMDTextureAlphaMode([255, 255, 0, 0])).toBe('cutout')
    expect(resolveMMDTextureAlphaMode([255, 255, 55, 55])).toBe('blend')
    expect(resolveMMDTextureAlphaMode([255, 255, 255])).toBeUndefined()
  })

  it('derives raster sidedness from the PMX double-sided flag', () => {
    expect(isPmxMaterialDoubleSided(0)).toBe(false)
    expect(isPmxMaterialDoubleSided(PmxObject.Material.Flag.EnabledToonEdge)).toBe(false)
    expect(isPmxMaterialDoubleSided(
      PmxObject.Material.Flag.IsDoubleSided | PmxObject.Material.Flag.EnabledToonEdge,
    )).toBe(true)
  })
})

describe('mmd alpha', () => {
  it('derives transparency from opacity, texture alpha and alpha morphs', () => {
    const material = new MMDToonMaterial(parameters())
    expect(material.transparent).toBe(false)

    material.alphaMorph = true
    material.updateAlpha()
    expect(material.transparent).toBe(true)

    material.alphaMorph = false
    material.opacity = 0.5
    material.updateAlpha()
    expect(material.transparent).toBe(true)
    expect(material.depthWrite).toBe(true)
  })

  it('renders texture cutout as alpha test on both backends', () => {
    for (const Material of [MMDToonMaterial, MMDToonNodeMaterial]) {
      const material = new Material(parameters())
      material.textureAlphaMode = 'cutout'
      material.updateAlpha()

      expect(material.transparent).toBe(false)
      expect(material.alphaTest).toBe(0.5)
    }
  })

  it('keeps alpha results local when materials share a diffuse texture', () => {
    const map = new Texture()
    const cutout = new MMDToonMaterial({ ...parameters(), map })
    const blend = new MMDToonMaterial({ ...parameters(), map })

    cutout.textureAlphaMode = 'cutout'
    cutout.updateAlpha()
    blend.textureAlphaMode = 'blend'
    blend.updateAlpha()

    expect(cutout.transparent).toBe(false)
    expect(blend.transparent).toBe(true)
  })

  it('applies texture alpha passed as a constructor parameter', () => {
    const material = new MMDToonMaterial({ ...parameters(), textureAlphaMode: 'blend' })

    expect(material.transparent).toBe(true)
  })

  it('keeps a user-set alphaTest as a cutout on both backends', () => {
    for (const Material of [MMDToonMaterial, MMDToonNodeMaterial]) {
      const material = new Material({ alphaTest: 0.25, textureAlphaMode: 'blend' })
      expect(material.alphaTest).toBe(0.25)
      expect(material.transparent).toBe(false)

      material.updateAlpha()
      expect(material.alphaTest).toBe(0.25)
      expect(material.clone().alphaTest).toBe(0.25)
    }
  })

  it('does not mistake a derived cutout threshold for a user-set one after copy', () => {
    const source = new MMDToonMaterial({ textureAlphaMode: 'cutout' })
    const target = source.clone()

    target.textureAlphaMode = 'blend'
    target.updateAlpha()

    expect(source.alphaTest).toBe(0.5)
    expect(target.alphaTest).toBe(0)
    expect(target.transparent).toBe(true)
  })

  it('keeps single-sided materials single-sided', () => {
    expect(new MMDToonMaterial({ side: FrontSide }).side).toBe(FrontSide)
  })

  it('flags materials whose morphs can change opacity', () => {
    const material = new MMDToonMaterial(parameters())
    const morph: PmxObject.Morph.MaterialMorph = {
      category: 4,
      elements: [{
        ambient: [0, 0, 0],
        diffuse: [1, 1, 1, 0.5],
        edgeColor: [0, 0, 0, 0],
        edgeSize: 0,
        index: 0,
        shininess: 0,
        specular: [0, 0, 0],
        sphereTextureColor: [0, 0, 0, 0],
        textureColor: [0, 0, 0, 0],
        toonTextureColor: [0, 0, 0, 0],
        type: 1,
      }],
      englishName: 'alpha',
      name: 'alpha',
      type: 8,
    }

    applyMorphTransparencyFix([material], [morph])

    expect(material.alphaMorph).toBe(true)
    expect(material.transparent).toBe(true)
  })
})
