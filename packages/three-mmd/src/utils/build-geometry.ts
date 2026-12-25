import type { SkinnedMesh } from 'three'

import { PmxObject } from 'babylon-mmd/esm/Loader/Parser/pmxObject'
import { BufferAttribute, BufferGeometry } from 'three'

/**
 * Ensures every PMX morph has a slot in `morphTargetDictionary` /
 * `morphTargetInfluences`, even though only vertex-bearing morphs get a GPU
 * position target (`geometry.morphAttributes.position`). Vertex-bearing
 * morphs keep indices `0 .. K-1`; non-vertex morphs follow at `K .. N-1`.
 * Safe because Three.js loops over the geometry morph attributes, not over
 * `morphTargetInfluences.length`. No-op when already installed.
 */
export const installMMDMorphTargets = (pmx: PmxObject, mesh: SkinnedMesh): void => {
  const morphCount = pmx.morphs.length
  if (morphCount === 0)
    return

  const geometry = mesh.geometry as BufferGeometry | undefined
  const indexMap = geometry?.userData?.mmdMorphIndexMap as number[] | undefined
  const resolve = (pmxIndex: number): number => indexMap?.[pmxIndex] ?? pmxIndex

  const dictionary: Record<string, number> = {}
  pmx.morphs.forEach((morph, pmxIndex) => {
    dictionary[morph.name] = resolve(pmxIndex)
  })

  const influences = mesh.morphTargetInfluences
  const existingDictionary = mesh.morphTargetDictionary
  if (
    influences !== undefined
    && influences.length >= morphCount
    && existingDictionary !== undefined
    && Object.entries(dictionary).every(([name, index]) => existingDictionary[name] === index)
  ) {
    return
  }

  const gpuMorphCount = geometry?.morphAttributes.position?.length ?? 0
  const nextInfluences = Array.from<number>({ length: morphCount }).fill(0)
  pmx.morphs.forEach((morph, pmxIndex) => {
    const influenceIndex = resolve(pmxIndex)
    let previousIndex: number | undefined
    if (indexMap !== undefined)
      previousIndex = influenceIndex < gpuMorphCount ? influenceIndex : undefined
    else
      previousIndex = existingDictionary?.[morph.name] ?? pmxIndex
    nextInfluences[influenceIndex] = previousIndex !== undefined ? (influences?.[previousIndex] ?? 0) : 0
  })

  mesh.morphTargetInfluences = nextInfluences
  mesh.morphTargetDictionary = dictionary
}

export const buildGeometry = (pmx: PmxObject): BufferGeometry => {
  const geometry = new BufferGeometry()

  const vertexCount = pmx.vertices.length
  const positions = new Float32Array(vertexCount * 3)
  const normals = new Float32Array(vertexCount * 3)
  const uvs = new Float32Array(vertexCount * 2)

  const skinIndices = new Uint16Array(vertexCount * 4)
  const skinWeights = new Float32Array(vertexCount * 4)
  const sdefMask = new Float32Array(vertexCount)
  const sdefC = new Float32Array(vertexCount * 3)
  const sdefRW0 = new Float32Array(vertexCount * 3)
  const sdefRW1 = new Float32Array(vertexCount * 3)

  pmx.vertices.forEach((v, i) => {
    const position = [v.position[0], v.position[1], v.position[2]]
    const normal = [v.normal[0], v.normal[1], v.normal[2]]
    positions.set(position, i * 3)
    normals.set(normal, i * 3)
    uvs.set(v.uv, i * 2)

    switch (v.weightType) {
      case PmxObject.Vertex.BoneWeightType.Bdef1: {
        const bw = v.boneWeight as PmxObject.Vertex.BoneWeight<PmxObject.Vertex.BoneWeightType.Bdef1>
        skinIndices.set([bw.boneIndices, 0, 0, 0], i * 4)
        skinWeights.set([1, 0, 0, 0], i * 4)
        break
      }
      case PmxObject.Vertex.BoneWeightType.Bdef2: {
        const bw = v.boneWeight as PmxObject.Vertex.BoneWeight<PmxObject.Vertex.BoneWeightType.Bdef2>
        skinIndices.set(bw.boneIndices, i * 4)
        skinWeights.set([bw.boneWeights, 1 - bw.boneWeights, 0, 0], i * 4)
        break
      }
      case PmxObject.Vertex.BoneWeightType.Bdef4:
      case PmxObject.Vertex.BoneWeightType.Qdef: { // QDEF is not supported, fallback to BDEF4
        const bw = v.boneWeight as PmxObject.Vertex.BoneWeight<PmxObject.Vertex.BoneWeightType.Bdef4>
        skinIndices.set(bw.boneIndices, i * 4)
        skinWeights.set(bw.boneWeights, i * 4)
        break
      }
      case PmxObject.Vertex.BoneWeightType.Sdef: {
        const bw = v.boneWeight as PmxObject.Vertex.BoneWeight<PmxObject.Vertex.BoneWeightType.Sdef>
        skinIndices.set([bw.boneIndices[0], bw.boneIndices[1], 0, 0], i * 4)
        const sdefWeights = bw.boneWeights
        const weight0 = sdefWeights.boneWeight0
        const weight1 = 1 - weight0
        skinWeights.set([weight0, weight1, 0, 0], i * 4)
        sdefMask[i] = 1
        sdefC.set(sdefWeights.c, i * 3)
        for (let axis = 0; axis < 3; axis++) {
          const center = sdefWeights.c[axis]
          const r0 = sdefWeights.r0[axis]
          const r1 = sdefWeights.r1[axis]
          const weightedR = r0 * weight0 + r1 * weight1

          // The shader consumes RW0/RW1, not the raw PMX R0/R1 values.
          sdefRW0[i * 3 + axis] = (center + center + r0 - weightedR) * 0.5
          sdefRW1[i * 3 + axis] = (center + center + r1 - weightedR) * 0.5
        }
        break
      }
    }
  })

  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
  geometry.setAttribute('skinIndex', new BufferAttribute(skinIndices, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(skinWeights, 4))
  // These loader-owned attributes are consumed by the MMD SDEF shader patch.
  // They are present for every mesh so material variants can share one layout.
  geometry.setAttribute('mmdSdefMask', new BufferAttribute(sdefMask, 1))
  geometry.setAttribute('mmdSdefC', new BufferAttribute(sdefC, 3))
  geometry.setAttribute('mmdSdefRW0', new BufferAttribute(sdefRW0, 3))
  geometry.setAttribute('mmdSdefRW1', new BufferAttribute(sdefRW1, 3))

  const indices = Array.from(pmx.indices)
  geometry.setIndex(indices)

  let faceIndex = 0
  for (const material of pmx.materials) {
    geometry.addGroup(faceIndex, material.indexCount, pmx.materials.indexOf(material))
    faceIndex += material.indexCount
  }

  // Morph targets: only vertex-deforming morphs get a GPU position target,
  // stored as deltas (`morphTargetsRelative`). Bone, material and UV morphs
  // are evaluated by the MMD runtime from `morphTargetInfluences` slots that
  // `installMMDMorphTargets` appends after the GPU targets.
  const morphCount = pmx.morphs.length
  const vertexBearing = Array.from<boolean>({ length: morphCount }).fill(false)

  pmx.morphs.forEach((morph, morphIndex) => {
    if (morph.type === PmxObject.Morph.Type.VertexMorph) {
      vertexBearing[morphIndex] = morph.indices.length > 0
    }
    else if (morph.type === PmxObject.Morph.Type.GroupMorph) {
      for (let i = 0; i < morph.indices.length; i++) {
        const targetIndex = morph.indices[i]
        const ratio = morph.ratios[i]

        if (targetIndex < 0 || targetIndex >= morphCount) {
          console.warn(`buildGeometry: Group morph "${morph.name}" references invalid morph index ${targetIndex}; skipping.`)
          continue
        }

        const targetMorph = pmx.morphs[targetIndex]

        // PMX does not support nesting group morphs. Treat malformed nesting as
        // recoverable model data instead of recursively applying it.
        if (targetMorph.type === PmxObject.Morph.Type.GroupMorph) {
          console.warn(`buildGeometry: Group morph "${morph.name}" references group morph index ${targetIndex}; skipping unsupported nesting.`)
          continue
        }

        if (
          targetMorph.type === PmxObject.Morph.Type.VertexMorph
          && targetMorph.indices.length > 0
          && ratio !== 0
        ) {
          vertexBearing[morphIndex] = true
        }
      }
    }
  })

  // Vertex-bearing morphs take influence indices 0..K-1 (PMX order);
  // every other morph follows at K..N-1 (PMX order).
  const mmdMorphIndexMap = Array.from<number>({ length: morphCount }).fill(0)
  let nextVertexIndex = 0
  for (let morphIndex = 0; morphIndex < morphCount; morphIndex++) {
    if (vertexBearing[morphIndex])
      mmdMorphIndexMap[morphIndex] = nextVertexIndex++
  }
  let nextNonVertexIndex = nextVertexIndex
  for (let morphIndex = 0; morphIndex < morphCount; morphIndex++) {
    if (!vertexBearing[morphIndex])
      mmdMorphIndexMap[morphIndex] = nextNonVertexIndex++
  }

  const nonVertexMorphs = pmx.morphs.flatMap((morph, pmxIndex) => vertexBearing[pmxIndex]
    ? []
    : [{ name: morph.name, pmxIndex }])
  geometry.userData.mmdMorphIndexMap = mmdMorphIndexMap
  geometry.userData.mmdNonVertexMorphs = nonVertexMorphs

  const updateAttributes = (
    attribute: BufferAttribute,
    morph: PmxObject.Morph.VertexMorph,
    ratio: number,
  ) => {
    for (let i = 0; i < morph.indices.length; i++) {
      const index = morph.indices[i]
      if (index < 0 || index >= vertexCount)
        continue
      attribute.array[index * 3 + 0] += morph.positions[i * 3 + 0] * ratio
      attribute.array[index * 3 + 1] += morph.positions[i * 3 + 1] * ratio
      attribute.array[index * 3 + 2] += morph.positions[i * 3 + 2] * ratio
    }
  }

  const morphPositions: BufferAttribute[] = []
  pmx.morphs.forEach((morph, morphIndex) => {
    if (!vertexBearing[morphIndex])
      return

    const attribute = new BufferAttribute(new Float32Array(vertexCount * 3), 3)
    attribute.name = morph.name

    if (morph.type === PmxObject.Morph.Type.GroupMorph) {
      for (let i = 0; i < morph.indices.length; i++) {
        const targetIndex = morph.indices[i]

        if (targetIndex < 0 || targetIndex >= morphCount)
          continue

        const targetMorph = pmx.morphs[targetIndex]
        if (targetMorph.type === PmxObject.Morph.Type.VertexMorph)
          updateAttributes(attribute, targetMorph, morph.ratios[i])
      }
    }
    else if (morph.type === PmxObject.Morph.Type.VertexMorph) {
      updateAttributes(attribute, morph, 1.0)
    }

    morphPositions.push(attribute)
  })

  if (morphPositions.length > 0)
    geometry.morphAttributes.position = morphPositions
  geometry.morphTargetsRelative = true

  geometry.computeBoundingSphere()

  return geometry
}
