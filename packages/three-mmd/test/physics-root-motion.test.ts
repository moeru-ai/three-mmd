/// <reference types="node" />
// Exercises the Ammo physics package against a real model. It lives here
// because this package already depends on the PMX/PMD reader.
import { readFileSync } from 'node:fs'

import { PmdReader } from 'babylon-mmd/esm/Loader/Parser/pmdReader'
import { MeshBasicMaterial, SkinnedMesh } from 'three'
import { describe, expect, it } from 'vitest'

import { getAmmo } from '../../three-mmd-physics-ammo/src/ammo-runtime'
import { initAmmo } from '../../three-mmd-physics-ammo/src/init-ammo'
import { MmdAmmoPhysicsModel } from '../../three-mmd-physics-ammo/src/mmd-ammo-physics-model'
import { buildBones } from '../src/utils/build-bones'
import { buildGeometry } from '../src/utils/build-geometry'
import { MMD } from '../src/utils/mmd'
import { postParseProcessing } from '../src/utils/post-parse'

describe('ammo physics root motion', () => {
  it('keeps joined bodies together when the model is dragged and turned', async () => {
    await initAmmo()
    const file = readFileSync(new URL('../../../examples/vanilla/src/assets/miku/miku_v2.pmd', import.meta.url))
    const pmx = postParseProcessing(await PmdReader.ParseAsync(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    ))
    const mesh = buildBones(pmx, new SkinnedMesh(buildGeometry(pmx), new MeshBasicMaterial()))
    const mmd = new MMD(pmx, mesh)
    const model = new MmdAmmoPhysicsModel(getAmmo(), mmd)
    mmd.physics = {
      affectsIK: true,
      createHelper: () => ({}) as never,
      update: delta => model.update(delta),
    }
    mmd.warmupPhysics()

    const origin = (index: number) => {
      const { x, y, z } = (() => {
        const o = model.bodies[index]!.body.getWorldTransform().getOrigin()
        return { x: o.x(), y: o.y(), z: o.z() }
      })()
      return [x, y, z]
    }
    const distance = (a: number, b: number) =>
      Math.hypot(...origin(a).map((value, axis) => value - origin(b)[axis]))
    const joints = pmx.joints
      .filter(joint => model.bodies[joint.rigidbodyIndexA] && model.bodies[joint.rigidbodyIndexB])
      .map(joint => ({ a: joint.rigidbodyIndexA, b: joint.rigidbodyIndexB }))
      .map(pair => ({ ...pair, rest: distance(pair.a, pair.b) }))
      .filter(pair => pair.rest > 1e-3)
    expect(joints.length).toBeGreaterThan(0)

    let worst = 0
    const step = () => {
      mmd.beforeUpdate()
      mmd.update(1 / 60)
      for (const { a, b, rest } of joints)
        worst = Math.max(worst, distance(a, b) / rest)
    }

    for (let frame = 0; frame < 20; frame++) {
      mesh.position.x += 0.4
      step()
    }
    for (let frame = 0; frame < 20; frame++) {
      mesh.rotation.y += 0.15
      step()
    }

    mmd.dispose()
    // Without root motion compensation the joints stretch past 2x.
    expect(worst).toBeLessThan(1.15)
  }, 60000)
})
