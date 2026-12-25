import type { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import type { Material, SkinnedMesh } from 'three'

import type { MMDMaterial, MMDMaterialEvaluatedState } from './types'

import { PmxObject as Pmx } from 'babylon-mmd/esm/Loader/Parser/pmxObject'

import { applyMMDMaterialMorph, createMMDMaterialEvaluatedState } from './morph'
import { isMMDMaterial } from './types'

interface Contribution {
  /** Index of the PMX morph whose weight drives it, and the group ratio it passes through. */
  morph: number
  ratio: number
}

type MaterialMorph = PmxObject.Morph.MaterialMorph

/**
 * Evaluates PMX material morphs from `mesh.morphTargetInfluences`, so material
 * morphs are driven with the same weights as vertex morphs (including through
 * group morphs). Materials are only touched when a relevant weight changes.
 */
export class MMDMaterialMorphs {
  private readonly bases = new Map<number, MMDMaterialEvaluatedState>()
  /** Material morphs and the weights they contribute through, in PMX order. */
  private readonly contributions: { contribution: Contribution, morph: MaterialMorph }[] = []
  private readonly materialIndices = new Set<number>()
  private readonly mesh: SkinnedMesh
  private readonly pmxMaterials: readonly PmxObject.Material[]
  private previous: number[] | undefined

  constructor(pmx: PmxObject, mesh: SkinnedMesh) {
    this.mesh = mesh
    this.pmxMaterials = pmx.materials
    const morphIndexMap = mesh.geometry?.userData?.mmdMorphIndexMap as number[] | undefined
    const resolve = (pmxIndex: number): number => morphIndexMap?.[pmxIndex] ?? pmxIndex
    pmx.morphs.forEach((morph, index) => {
      if (morph.type === Pmx.Morph.Type.MaterialMorph) {
        this.contributions.push({ contribution: { morph: resolve(index), ratio: 1 }, morph })
      }
      else if (morph.type === Pmx.Morph.Type.GroupMorph) {
        morph.indices.forEach((child, position) => {
          const target = pmx.morphs[child]
          if (target?.type === Pmx.Morph.Type.MaterialMorph)
            this.contributions.push({ contribution: { morph: resolve(index), ratio: morph.ratios[position] }, morph: target })
        })
      }
    })

    for (const { morph } of this.contributions) {
      for (const element of morph.elements) {
        if (element.index === -1)
          pmx.materials.forEach((_, index) => this.materialIndices.add(index))
        else
          this.materialIndices.add(element.index)
      }
    }
  }

  public update(): void {
    const weights = this.mesh.morphTargetInfluences
    const source: Material | Material[] = this.mesh.material
    if (this.contributions.length === 0 || weights === undefined || !Array.isArray(source))
      return
    const materials: Material[] = source

    const current = this.contributions.map(({ contribution }) => (weights[contribution.morph] ?? 0) * contribution.ratio)
    if (this.previous?.every((value, index) => value === current[index]) === true)
      return
    // The first evaluation of an untouched model has nothing to restore.
    const first = this.previous === undefined
    this.previous = current
    if (first && current.every(value => value === 0))
      return

    const states = new Map<number, MMDMaterialEvaluatedState>()
    for (const index of this.materialIndices) {
      const material = materials.at(index)
      if (material !== undefined && isMMDMaterial(material))
        states.set(index, this.cloneBase(index, material))
    }

    // Multiplicative elements first, so the additive ones are not scaled by them.
    for (const additive of [false, true]) {
      this.contributions.forEach(({ morph }, position) => {
        const weight = current[position]
        if (weight === 0)
          return
        for (const element of morph.elements) {
          if ((element.type === 1) !== additive)
            continue
          const targets = element.index === -1 ? states.keys() : [element.index]
          for (const index of targets) {
            const state = states.get(index)
            if (state !== undefined)
              applyMMDMaterialMorph(state, element, weight)
          }
        }
      })
    }

    for (const [index, state] of states)
      (materials[index] as MMDMaterial).applyMMDMaterialState(state)
  }

  private cloneBase(index: number, material: MMDMaterial): MMDMaterialEvaluatedState {
    let base = this.bases.get(index)
    if (base === undefined) {
      const source = material as MMDMaterial & Parameters<typeof createMMDMaterialEvaluatedState>[0]
      const pmxMaterial = this.pmxMaterials[index]
      const edgeVisible = typeof pmxMaterial?.flag === 'number'
        ? (pmxMaterial.flag & Pmx.Material.Flag.EnabledToonEdge) !== 0
        : undefined
      base = createMMDMaterialEvaluatedState({
        ambient: source.ambient,
        color: source.color,
        edgeVisible,
        opacity: source.opacity,
        shininess: source.shininess,
        specular: source.specular,
        userData: source.userData,
      })
      this.bases.set(index, base)
    }
    return createMMDMaterialEvaluatedState({
      ambient: base.ambient,
      color: base.diffuse,
      edgeColor: base.edgeColor,
      edgeSize: base.edgeSize,
      edgeVisible: base.edgeVisible,
      opacity: base.opacity,
      shininess: base.shininess,
      specular: base.specular,
    })
  }
}
