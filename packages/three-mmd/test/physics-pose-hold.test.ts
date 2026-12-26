/// <reference types="node" />
// Frames without a fresh physics result must keep the simulated pose instead of
// the restored animation pose. Runs both backends against a real model.
import type { AmmoWorkerOutboundMessage } from '../../three-mmd-physics-ammo/src/worker-protocol'

import { readFileSync } from 'node:fs'

import { PmdReader } from 'babylon-mmd/esm/Loader/Parser/pmdReader'
import { MeshBasicMaterial, SkinnedMesh, Vector3 } from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createMMDAmmoWorkerPhysics } from '../../three-mmd-physics-ammo/src/mmd-ammo-worker-physics'
import { AmmoWorkerHandler } from '../../three-mmd-physics-ammo/src/worker-transport'
import { MMDSpringBonePhysics } from '../../three-mmd-physics-springbone/src'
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

const flush = async () => {
  for (let i = 0; i < 5; i++)
    await new Promise(resolve => setImmediate(resolve))
}

type Listener = (event: { data: AmmoWorkerOutboundMessage }) => void

/** In-process worker whose replies arrive only when `deliver` is called. */
class DelayedWorker {
  public steps = 0
  private readonly handler = new AmmoWorkerHandler({ postMessage: message => this.replies.push(message) })
  private readonly listeners: Listener[] = []
  private readonly replies: AmmoWorkerOutboundMessage[] = []

  public addEventListener(_type: 'message', listener: Listener) {
    this.listeners.push(listener)
  }

  public deliver() {
    for (const data of this.replies.splice(0)) {
      if (data.type === 'ammo:stepped')
        this.steps++
      this.listeners.forEach(listener => listener({ data }))
    }
  }

  public postMessage(message: unknown) {
    void this.handler.handleMessage(structuredClone(message) as never)
  }

  public terminate() {
    this.handler.dispose()
  }
}

const createWorkerMmd = async () => {
  const mmd = await createMmd()
  const worker = new DelayedWorker()
  mmd.setPhysics(createMMDAmmoWorkerPhysics({
    // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type -- structural mock, not a real DOM Worker
    createWorker: () => worker as unknown as Worker,
    transport: 'postMessage',
  }))
  await flush()
  return { mmd, worker }
}

const frame = (mmd: MMD, delta: number) => {
  mmd.beforeUpdate()
  mmd.update(delta)
}

const dynamicBones = (mmd: MMD) => mmd.pmx.rigidBodies
  .filter(body => body.physicsMode !== 0 && body.boneIndex >= 0)
  .map(body => mmd.mesh.skeleton.bones[body.boneIndex])

const rotations = (mmd: MMD) => dynamicBones(mmd).map(bone => bone.quaternion.clone())
const positions = (mmd: MMD) => dynamicBones(mmd).map(bone =>
  mmd.mesh.worldToLocal(bone.getWorldPosition(new Vector3())))

const largestTurn = (from: ReturnType<typeof rotations>, to: ReturnType<typeof rotations>) =>
  Math.max(...from.map((rotation, index) => rotation.angleTo(to[index])))

describe('physics pose hold', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('keeps the spring bone pose between fixed steps and while paused', async () => {
    const mmd = await createMmd()
    mmd.setPhysics(MMDSpringBonePhysics)
    const rest = rotations(mmd)
    mmd.mesh.rotation.x = 0.5
    for (let i = 0; i < 60; i++)
      frame(mmd, 1 / 60)

    const settled = rotations(mmd)
    expect(largestTurn(rest, settled)).toBeGreaterThan(0.05)

    frame(mmd, 0)
    expect(largestTurn(settled, rotations(mmd))).toBeLessThan(1e-5)

    for (let i = 0; i < 12; i++) {
      frame(mmd, 1 / 240)
      expect(largestTurn(rest, rotations(mmd))).toBeGreaterThan(0.05)
    }
  })

  it('keeps the worker pose while a step is in flight', async () => {
    const { mmd, worker } = await createWorkerMmd()
    const rest = rotations(mmd)
    mmd.mesh.rotation.x = 0.5
    for (let i = 0; i < 60; i++) {
      frame(mmd, 1 / 60)
      await flush()
      worker.deliver()
    }
    frame(mmd, 1 / 60)

    const simulated = rotations(mmd)
    expect(largestTurn(rest, simulated)).toBeGreaterThan(0.05)
    frame(mmd, 1 / 60)
    expect(largestTurn(simulated, rotations(mmd))).toBeLessThan(1e-5)
  })

  it('carries a worker pose along when the model moved after its dispatch', async () => {
    const { mmd, worker } = await createWorkerMmd()
    for (let i = 0; i < 30; i++) {
      frame(mmd, 1 / 60)
      await flush()
      worker.deliver()
    }
    const before = positions(mmd)

    mmd.mesh.position.x += 50
    for (let i = 0; i < 3; i++) {
      frame(mmd, 1 / 60)
      const after = positions(mmd)
      expect(Math.max(...before.map((position, index) => position.distanceTo(after[index])))).toBeLessThan(1)
      await flush()
      worker.deliver()
    }
  })

  it('does not apply root motion twice when a reset lands while a step is in flight', async () => {
    const { mmd, worker } = await createWorkerMmd()
    const before = positions(mmd)
    frame(mmd, 1 / 60)
    mmd.mesh.position.x += 50
    frame(mmd, 1 / 60)
    mmd.physics?.reset?.()
    for (let i = 0; i < 3; i++) {
      await flush()
      worker.deliver()
      frame(mmd, 1 / 60)
    }

    const after = positions(mmd)
    expect(Math.max(...before.map((position, index) => position.distanceTo(after[index])))).toBeLessThan(5)
  })

  it('warms the worker up as far as the synchronous frames would', async () => {
    const stepped = await createWorkerMmd()
    for (let i = 0; i < 60; i++) {
      frame(stepped.mmd, 1 / 60)
      await flush()
      stepped.worker.deliver()
    }
    frame(stepped.mmd, 0)

    const warmed = await createWorkerMmd()
    warmed.mmd.warmupPhysics(60)
    await flush()
    warmed.worker.deliver()
    frame(warmed.mmd, 0)

    expect(warmed.worker.steps).toBe(1)
    expect(largestTurn(rotations(stepped.mmd), rotations(warmed.mmd))).toBeLessThan(1e-3)
  })
})
