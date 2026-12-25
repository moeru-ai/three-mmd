import type { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import type { BufferAttribute, InterleavedBufferAttribute, SkinnedMesh } from 'three'

import { PmxObject as Pmx } from 'babylon-mmd/esm/Loader/Parser/pmxObject'

interface Contribution {
  morph: PmxObject.Morph.UvMorph
  ratio: number
  /** Resolved `morphTargetInfluences` index driving this contribution. */
  source: number
}

interface TouchedVertex {
  index: number
  u: number
  v: number
}

/**
 * Evaluates PMX UV morphs on the CPU by rewriting the sparse `uv` vertices
 * they touch (primary UV only). Works identically for WebGL and WebGPU
 * materials because it mutates the standard `uv` attribute. Only runs when
 * a relevant morph weight actually changes.
 */
export class MMDUvMorphs {
  private readonly contributions: Contribution[] = []
  private readonly mesh: SkinnedMesh
  private previous: number[] | undefined
  private readonly touched: TouchedVertex[] = []

  private get uvAttribute(): BufferAttribute | InterleavedBufferAttribute | undefined {
    return this.mesh.geometry?.getAttribute('uv')
  }

  constructor(pmx: PmxObject, mesh: SkinnedMesh) {
    this.mesh = mesh
    const morphIndexMap = mesh.geometry?.userData?.mmdMorphIndexMap as number[] | undefined
    const resolve = (pmxIndex: number): number => morphIndexMap?.[pmxIndex] ?? pmxIndex
    pmx.morphs.forEach((morph, index) => {
      if (morph.type === Pmx.Morph.Type.UvMorph) {
        this.contributions.push({ morph, ratio: 1, source: resolve(index) })
      }
      else if (morph.type === Pmx.Morph.Type.GroupMorph) {
        morph.indices.forEach((child, position) => {
          const target = pmx.morphs[child]
          if (target?.type === Pmx.Morph.Type.UvMorph)
            this.contributions.push({ morph: target, ratio: morph.ratios[position], source: resolve(index) })
        })
      }
    })

    const uvAttribute = this.uvAttribute
    if (uvAttribute === undefined)
      return

    const seen = new Set<number>()
    for (const { morph } of this.contributions) {
      for (const vertexIndex of morph.indices) {
        if (vertexIndex < 0 || vertexIndex >= uvAttribute.count || seen.has(vertexIndex))
          continue
        seen.add(vertexIndex)
        this.touched.push({
          index: vertexIndex,
          u: uvAttribute.getX(vertexIndex),
          v: uvAttribute.getY(vertexIndex),
        })
      }
    }
  }

  public update(): void {
    if (this.contributions.length === 0)
      return

    const weights = this.mesh.morphTargetInfluences
    const uvAttribute = this.uvAttribute
    if (weights === undefined || uvAttribute === undefined)
      return

    const current = this.contributions.map(({ ratio, source }) => {
      const value = (weights[source] ?? 0) * ratio
      return Number.isFinite(value) ? value : 0
    })
    if (this.previous?.every((value, index) => value === current[index]) === true)
      return
    // The first evaluation of an untouched model has nothing to restore.
    const first = this.previous === undefined
    this.previous = current
    if (first && current.every(value => value === 0))
      return

    for (const vertex of this.touched)
      uvAttribute.setXY(vertex.index, vertex.u, vertex.v)

    this.contributions.forEach(({ morph }, position) => {
      const weight = current[position]
      if (weight === 0)
        return
      for (let i = 0; i < morph.indices.length; i++) {
        const vertexIndex = morph.indices[i]
        if (vertexIndex < 0 || vertexIndex >= uvAttribute.count)
          continue
        uvAttribute.setXY(
          vertexIndex,
          uvAttribute.getX(vertexIndex) + morph.offsets[i * 4 + 0] * weight,
          uvAttribute.getY(vertexIndex) + morph.offsets[i * 4 + 1] * weight,
        )
      }
    })

    uvAttribute.needsUpdate = true
  }
}
