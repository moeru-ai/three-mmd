import type { AmmoWorkerOutboundMessage } from '../src/worker-protocol'

import { PmxObject } from '@moeru/three-mmd'
import { Bone, Skeleton, SkinnedMesh, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'

import {
  createMMDAmmoWorkerPhysics,
  createMMDAmmoWorkerPlugin,
  MMDAmmoWorkerPlugin,
} from '../src/mmd-ammo-worker-physics'
import { AmmoWorkerHandler } from '../src/worker-transport'

class MockWorker {
  public handler: AmmoWorkerHandler
  public onmessage: ((event: { data: AmmoWorkerOutboundMessage }) => void) | null = null
  public terminated = false
  private readonly listeners: Array<(event: { data: AmmoWorkerOutboundMessage }) => void> = []

  public constructor() {
    this.handler = new AmmoWorkerHandler({
      postMessage: (message) => {
        const event = { data: message }
        for (const listener of this.listeners)
          listener(event)
        this.onmessage?.(event)
      },
    })
  }

  public addEventListener(
    _type: 'message',
    listener: (event: { data: AmmoWorkerOutboundMessage }) => void,
  ) {
    this.listeners.push(listener)
  }

  public postMessage(message: unknown, _transfer?: Transferable[]) {
    void this.handler.handleMessage(message as never)
  }

  public terminate() {
    this.terminated = true
    this.handler.dispose()
  }
}

const createMMD = () => {
  const bone = new Bone()
  bone.name = 'bone0'
  bone.position.set(0, 10, 0)
  const mesh = new SkinnedMesh()
  mesh.add(bone)
  mesh.bind(new Skeleton([bone]))
  mesh.updateMatrixWorld(true)

  const rigidBody = {
    angularDamping: 0,
    boneIndex: 0,
    collisionGroup: 0,
    collisionMask: 0xFFFF,
    friction: 0.5,
    linearDamping: 0,
    mass: 1,
    name: 'bone0',
    physicsMode: PmxObject.RigidBody.PhysicsMode.Physics,
    repulsion: 0,
    shapePosition: [0, 10, 0],
    shapeRotation: [0, 0, 0],
    shapeSize: [1, 0, 0],
    shapeType: PmxObject.RigidBody.ShapeType.Sphere,
  } as PmxObject.RigidBody

  return {
    bone,
    mesh,
    mmd: {
      mesh,
      pmx: { joints: [], rigidBodies: [rigidBody] },
      setPhysics: vi.fn(),
    },
  }
}

const flush = async (rounds = 5) => {
  for (let i = 0; i < rounds; i++)
    await new Promise(resolve => setImmediate(resolve))
}

describe('workerPhysicsService', () => {
  it('steps physics off-thread and moves bones from worker poses', async () => {
    const { bone, mmd } = createMMD()
    const workers: MockWorker[] = []
    const physics = createMMDAmmoWorkerPhysics({
      createWorker: () => {
        const worker = new MockWorker()
        workers.push(worker)
        // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type -- structural mock, not a real DOM Worker
        return worker as unknown as Worker
      },
      transport: 'postMessage',
    })(mmd as never)

    const startY = bone.position.y
    for (let i = 0; i < 90; i++) {
      physics.update(1 / 60)
      await flush(1)
    }

    expect(workers).toHaveLength(1)
    expect(bone.position.y).toBeLessThan(startY)

    physics.reset?.()
    await flush()
    physics.update(1 / 60)
    await flush()

    physics.setGravity?.(new Vector3(0, 0, 0))
    physics.dispose?.()
    // Injected workers are not owned, so dispose must not terminate them;
    // it still sends the dispose command to free the worker-side core.
    expect(workers[0].terminated).toBe(false)
    workers[0].terminate()
  })

  it('plugin installs the worker physics factory', async () => {
    const { mmd } = createMMD()
    const setPhysics = vi.fn()
    ;(mmd as { setPhysics: typeof setPhysics }).setPhysics = setPhysics

    const plugin = createMMDAmmoWorkerPlugin({
      // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type -- structural mock, not a real DOM Worker
      createWorker: () => new MockWorker() as unknown as Worker,
      transport: 'postMessage',
    })({} as never)
    expect(plugin.name).toContain('three-mmd-physics-ammo')

    await plugin.afterBuild?.(mmd as never)
    expect(setPhysics).toHaveBeenCalledWith(expect.any(Function))
  })

  it('plugin also works when registered directly with the loader', () => {
    const plugin = MMDAmmoWorkerPlugin({ manager: {}, resourcePath: '' } as never)
    expect(plugin.name).toContain('three-mmd-physics-ammo')
  })

  it('reset preserves the current animated bone pose', async () => {
    const { bone, mmd } = createMMD()
    const physics = createMMDAmmoWorkerPhysics({
      // eslint-disable-next-line @masknet/type-no-force-cast-via-top-type -- structural mock, not a real DOM Worker
      createWorker: () => new MockWorker() as unknown as Worker,
      transport: 'postMessage',
    })(mmd as never)

    // Simulate an animated pose far from the construction-time pose (y=10).
    bone.position.y = 15
    bone.updateMatrixWorld(true)

    physics.reset?.()
    // Reset must not snap the bone back to the initial transform.
    expect(bone.position.y).toBeCloseTo(15, 5)

    await flush()
    physics.update(1 / 60)
    await flush()
    // The worker body was re-seeded at y=15 and only falls a little in
    // one step, rather than restarting from y=10.
    expect(bone.position.y).toBeGreaterThan(13)

    physics.dispose?.()
  })
})
