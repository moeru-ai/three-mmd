import type { BufferGeometry, LoadingManager } from 'three'

import type {
  MMDMaterial,
  MMDMaterialConstructor,
  MMDMaterialParameters,
  MMDTextureAlphaMode,
} from '../../materials/types'
import type { TextureContext } from './types'

import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import {
  Color,
  DefaultLoadingManager,
  DoubleSide,
  FrontSide,
  SRGBColorSpace,
  TextureLoader,
} from 'three'
import { TGALoader } from 'three/addons/loaders/TGALoader.js'

import { MMDToonMaterial } from '../../materials/toon/mmd-toon-material'
import { checkImageTransparency, loadTextureResource } from './utils'

export const isPmxMaterialDoubleSided = (flag: number): boolean => (
  (flag & PmxObject.Material.Flag.IsDoubleSided) !== 0
)

const mapPmxToMaterialParameters = (
  material: PmxObject.Material,
  pmxTextures: readonly string[],
  geometry: BufferGeometry,
  ctx: TextureContext,
  groupIndex: number,
  onAlphaMode: (mode: MMDTextureAlphaMode) => void,
): MMDMaterialParameters => {
  const opacity = material.diffuse[3]
  const map = material.textureIndex === -1
    ? null
    : loadTextureResource(pmxTextures[material.textureIndex], ctx)

  const sphereBlendMode = material.sphereTextureMode === PmxObject.Material.SphereTextureMode.Multiply
    ? 'multiply'
    : material.sphereTextureMode === PmxObject.Material.SphereTextureMode.Add
      ? 'add'
      : null
  const sphereMap = material.sphereTextureIndex === -1 || sphereBlendMode === null
    ? null
    : loadTextureResource(pmxTextures[material.sphereTextureIndex], ctx)

  const isDefaultToonTexture = material.isSharedToonTexture || material.toonTextureIndex === -1
  const toonMapFileName = isDefaultToonTexture
    ? `toon${(`0${material.toonTextureIndex + 1}`).slice(-2)}.bmp`
    : pmxTextures[material.toonTextureIndex]

  if (map !== null && opacity === 1)
    checkImageTransparency(map, geometry, groupIndex, onAlphaMode)

  return {
    ambient: new Color().setRGB(...material.ambient, SRGBColorSpace),
    color: new Color().setRGB(material.diffuse[0], material.diffuse[1], material.diffuse[2], SRGBColorSpace),
    map,
    name: material.name,
    opacity,
    shininess: material.shininess,
    side: opacity !== 1 || isPmxMaterialDoubleSided(material.flag) ? DoubleSide : FrontSide,
    specular: new Color().setRGB(...material.specular, SRGBColorSpace),
    sphereBlendMode,
    sphereMap,
    toonMap: loadTextureResource(toonMapFileName, ctx, { isDefaultToonTexture, isToonTexture: true }),
  }
}

/**
 * Reads the PMX edge settings in the shape of Three's `OutlineEffect`, which
 * looks for `material.userData.outlineParameters`.
 */
export const mapPmxToOutlineParameters = (material: PmxObject.Material) => ({
  alpha: material.edgeColor[3],
  color: [material.edgeColor[0], material.edgeColor[1], material.edgeColor[2]],
  thickness: material.edgeSize / 300,
  visible: (material.flag & PmxObject.Material.Flag.EnabledToonEdge) !== 0 && material.edgeSize > 0,
})

/** Marks materials whose opacity a morph can change, so they start out in the transparent pass. */
export const applyMorphTransparencyFix = (materials: readonly MMDMaterial[], morphs: readonly PmxObject.Morph[]) => {
  for (const morph of morphs) {
    if (morph.type !== PmxObject.Morph.Type.MaterialMorph)
      continue

    for (const element of morph.elements) {
      const material = element.index === -1 ? undefined : materials[element.index]
      if (material === undefined || material.opacity === element.diffuse[3])
        continue

      material.alphaMorph = true
      material.updateAlpha()
    }
  }
}

export const buildMaterial = (
  data: PmxObject,
  geometry: BufferGeometry,
  resourcePath: string,
  customManager?: LoadingManager,
  MaterialType: MMDMaterialConstructor = MMDToonMaterial,
) => {
  const manager = customManager ?? DefaultLoadingManager
  const textureLoader = new TextureLoader(manager)
  textureLoader.setCrossOrigin('anonymous')
  let tgaLoader: TGALoader | undefined
  const ctx: TextureContext = {
    getTGALoader: () => (tgaLoader ??= new TGALoader(manager)),
    manager,
    resourcePath,
    textureLoader,
    textures: {},
  }

  const materials: MMDMaterial[] = []
  for (const [index, pmxMaterial] of data.materials.entries()) {
    const parameters = mapPmxToMaterialParameters(pmxMaterial, data.textures, geometry, ctx, index, (mode) => {
      const material = materials[index]
      material.textureAlphaMode = mode
      material.updateAlpha()
    })
    const material = new MaterialType(parameters)
    material.userData.outlineParameters = mapPmxToOutlineParameters(pmxMaterial)
    materials.push(material)
  }

  applyMorphTransparencyFix(materials, data.morphs)
  return materials
}
