import type { Color, Texture, Vector4 } from 'three'

import type { MMDMaterial, MMDMaterialEvaluatedState, MMDSphereBlendMode } from './types'

import { copyMMDAlpha } from './alpha'
import { applyMMDMaterialOutlineParameters } from './morph'

const textureColors = [
  'sphereTextureAdditiveColor',
  'sphereTextureMultiplicativeColor',
  'textureAdditiveColor',
  'textureMultiplicativeColor',
  'toonTextureAdditiveColor',
  'toonTextureMultiplicativeColor',
] as const

/** What `MMDToonMaterial` and `MMDToonNodeMaterial` have in common. */
interface ToonProperties extends MMDMaterial, Readonly<Record<typeof textureColors[number], Vector4>> {
  ambient: Color
  color: Color
  shininess: number
  specular: Color
  sphereBlendMode: MMDSphereBlendMode | null
  sphereMap: null | Texture
  toonMap: null | Texture
}

export const applyToonState = (material: ToonProperties, state: MMDMaterialEvaluatedState): void => {
  material.ambient.copy(state.ambient)
  material.color.copy(state.diffuse)
  material.opacity = state.opacity
  material.shininess = state.shininess
  material.specular.copy(state.specular)
  for (const name of textureColors)
    material[name].copy(state[name])
  applyMMDMaterialOutlineParameters(material, state)
  material.updateAlpha()
}

/** Copies the MMD-only properties, after the native ones were copied. */
export const copyToonProperties = (target: ToonProperties, source: ToonProperties): void => {
  target.alphaMorph = source.alphaMorph
  target.ambient.copy(source.ambient)
  target.sphereBlendMode = source.sphereBlendMode
  target.sphereMap = source.sphereMap
  target.textureAlphaMode = source.textureAlphaMode
  target.toonMap = source.toonMap
  for (const name of textureColors)
    target[name].copy(source[name])
  copyMMDAlpha(target, source)
  target.updateAlpha()
}
