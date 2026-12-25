import type { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import type { Material } from 'three'

import type { MMDMaterialEvaluatedState } from './types'

import { Color, Vector4 } from 'three'

interface MaterialStateSource {
  ambient?: Color
  color: Color
  edgeColor?: readonly number[] | Vector4
  edgeSize?: number
  edgeVisible?: boolean
  opacity: number
  shininess?: number
  specular?: Color
  userData?: { outlineParameters?: OutlineParametersShape }
}

interface OutlineParametersShape {
  alpha: number
  color: [number, number, number]
  thickness: number
  visible: boolean
}

const outlineParametersOf = (source: MaterialStateSource): OutlineParametersShape | undefined => (
  source.userData?.outlineParameters
)

/** Snapshots the base appearance of a material so morphs can be evaluated against it. */
export const createMMDMaterialEvaluatedState = (
  material: MaterialStateSource,
): MMDMaterialEvaluatedState => {
  const outline = outlineParametersOf(material)
  const edgeColor = material.edgeColor === undefined
    ? outline === undefined
      ? new Vector4(0, 0, 0, 1)
      : new Vector4(outline.color[0] ?? 0, outline.color[1] ?? 0, outline.color[2] ?? 0, outline.alpha)
    : material.edgeColor instanceof Vector4
      ? material.edgeColor.clone()
      : new Vector4(material.edgeColor[0] ?? 0, material.edgeColor[1] ?? 0, material.edgeColor[2] ?? 0, material.edgeColor[3] ?? 1)

  return {
    ambient: material.ambient?.clone() ?? new Color(0, 0, 0),
    diffuse: material.color.clone(),
    edgeColor,
    edgeSize: material.edgeSize ?? (outline === undefined ? 0 : outline.thickness * 300),
    edgeVisible: material.edgeVisible ?? outline?.visible ?? false,
    opacity: material.opacity,
    shininess: material.shininess ?? 0,
    specular: material.specular?.clone() ?? new Color(0, 0, 0),
    sphereTextureAdditiveColor: new Vector4(0, 0, 0, 0),
    sphereTextureMultiplicativeColor: new Vector4(1, 1, 1, 1),
    textureAdditiveColor: new Vector4(0, 0, 0, 0),
    textureMultiplicativeColor: new Vector4(1, 1, 1, 1),
    toonTextureAdditiveColor: new Vector4(0, 0, 0, 0),
    toonTextureMultiplicativeColor: new Vector4(1, 1, 1, 1),
  }
}

/**
 * Writes the evaluated edge state into `material.userData.outlineParameters`,
 * in the shape Three's `OutlineEffect` reads. Materials without existing
 * outline parameters are left untouched.
 */
export const applyMMDMaterialOutlineParameters = (
  material: Material,
  state: MMDMaterialEvaluatedState,
): void => {
  const outline = material.userData.outlineParameters as OutlineParametersShape | undefined
  if (outline === undefined)
    return

  outline.alpha = state.edgeColor.w
  outline.color[0] = state.edgeColor.x
  outline.color[1] = state.edgeColor.y
  outline.color[2] = state.edgeColor.z
  outline.thickness = state.edgeSize / 300
  outline.visible = state.edgeVisible && state.edgeSize > 0
}

const multiplyColor = (color: Color, value: readonly number[], weight: number): void => {
  color.r += (color.r * value[0] - color.r) * weight
  color.g += (color.g * value[1] - color.g) * weight
  color.b += (color.b * value[2] - color.b) * weight
}

const addColor = (color: Color, value: readonly number[], weight: number): void => {
  color.r += value[0] * weight
  color.g += value[1] * weight
  color.b += value[2] * weight
}

const multiplyVector4 = (vector: Vector4, value: readonly number[], weight: number): void => {
  vector.x += (vector.x * value[0] - vector.x) * weight
  vector.y += (vector.y * value[1] - vector.y) * weight
  vector.z += (vector.z * value[2] - vector.z) * weight
  vector.w += (vector.w * value[3] - vector.w) * weight
}

const addVector4 = (vector: Vector4, value: readonly number[], weight: number): void => {
  vector.x += value[0] * weight
  vector.y += value[1] * weight
  vector.z += value[2] * weight
  vector.w += value[3] * weight
}

/** Applies one PMX material morph element to an evaluated, mutable state. */
export const applyMMDMaterialMorph = (
  state: MMDMaterialEvaluatedState,
  element: PmxObject.Morph.MaterialMorph['elements'][number],
  weight: number,
): void => {
  const multiply = element.type === 0
  if (multiply) {
    multiplyColor(state.diffuse, element.diffuse, weight)
    state.opacity += (state.opacity * element.diffuse[3] - state.opacity) * weight
    multiplyColor(state.specular, element.specular, weight)
    state.shininess += (state.shininess * element.shininess - state.shininess) * weight
    multiplyColor(state.ambient, element.ambient, weight)
    multiplyVector4(state.textureMultiplicativeColor, element.textureColor, weight)
    multiplyVector4(state.sphereTextureMultiplicativeColor, element.sphereTextureColor, weight)
    multiplyVector4(state.toonTextureMultiplicativeColor, element.toonTextureColor, weight)
    multiplyVector4(state.edgeColor, element.edgeColor, weight)
    state.edgeSize += (state.edgeSize * element.edgeSize - state.edgeSize) * weight
  }
  else {
    addColor(state.diffuse, element.diffuse, weight)
    state.opacity += element.diffuse[3] * weight
    addColor(state.specular, element.specular, weight)
    state.shininess += element.shininess * weight
    addColor(state.ambient, element.ambient, weight)
    addVector4(state.textureAdditiveColor, element.textureColor, weight)
    addVector4(state.sphereTextureAdditiveColor, element.sphereTextureColor, weight)
    addVector4(state.toonTextureAdditiveColor, element.toonTextureColor, weight)
    addVector4(state.edgeColor, element.edgeColor, weight)
    state.edgeSize += element.edgeSize * weight
  }
}
