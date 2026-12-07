/// <reference types="node" />
// Exercises the spring bone package against a real model, for the same reason
// physics-root-motion.test.ts lives in this package.
import { readFileSync } from 'node:fs'

import { PmdReader } from 'babylon-mmd/esm/Loader/Parser/pmdReader'
import { MeshBasicMaterial, SkinnedMesh, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { MMDSpringBonePhysics } from '../../three-mmd-physics-springbone/src'
import { deriveJoints } from '../../three-mmd-physics-springbone/src/derive'
import { buildBones } from '../src/utils/build-bones'
import { buildGeometry } from '../src/utils/build-geometry'
import { MMD } from '../src/utils/mmd'
import { postParseProcessing } from '../src/utils/post-parse'

const createMmd = async () => {
  const file = readFileSync(new URL('../../../examples/vanilla/src/assets/miku/miku_v2.pmd', import.meta.url))
  const pmx = postParseProcessing(await PmdReader.ParseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  ))
  return new MMD(pmx, buildBones(pmx, new SkinnedMesh(buildGeometry(pmx), new MeshBasicMaterial())))
}

describe('spring bone physics', () => {
  it('derives a joint for every simulated bone that has a child', async () => {
    const mmd = await createMmd()
    const joints = deriveJoints(mmd)
    const names = joints.map(joint => joint.bone.name)

    expect(joints.length).toBeGreaterThan(0)
    expect(names.some(name => name.includes('髪'))).toBe(true)
    joints.forEach((joint) => {
      expect(joint.stiffness).toBeGreaterThanOrEqual(0)
      expect(joint.dragForce).toBeGreaterThan(0)
      expect(joint.dragForce).toBeLessThanOrEqual(0.9)
      expect(joint.hitRadius).toBeGreaterThanOrEqual(0)
    })
  })

  it('keeps hair near the rest pose, and leaves bone matrices recomposable by IK', async () => {
    const mmd = await createMmd()
    mmd.setPhysics(MMDSpringBonePhysics)
    const hair = mmd.mesh.skeleton.bones.find(bone => bone.name === '右髪６')!
    expect(hair.matrixAutoUpdate).toBe(true)

    mmd.mesh.updateMatrixWorld(true)
    const rest = new Vector3().setFromMatrixPosition(hair.matrixWorld)
    let farthest = 0
    for (let frame = 0; frame < 240; frame++) {
      mmd.beforeUpdate()
      mmd.update(1 / 60)
      farthest = Math.max(farthest, new Vector3().setFromMatrixPosition(hair.matrixWorld).distanceTo(rest))
    }

    expect(farthest).toBeLessThan(hair.parent!.position.length() * 4)
    expect(Number.isFinite(farthest)).toBe(true)
  })
})
