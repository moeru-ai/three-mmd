import { MMD } from '@moeru/three-mmd'
import { Vector3 } from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as packageExports from '../src'

const mocks = vi.hoisted(() => {
  const instances: Array<{
    dispose: ReturnType<typeof vi.fn>
    initialize: ReturnType<typeof vi.fn>
    setGravity: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
  }> = []

  return {
    ensureAmmo: vi.fn(async () => ({ initialized: true })),
    getAmmo: vi.fn(() => ({ initialized: true })),
    instances,
    setPhysics: vi.fn(),
  }
})

vi.mock('../src/ammo-runtime', () => ({
  ensureAmmo: mocks.ensureAmmo,
  getAmmo: mocks.getAmmo,
}))

vi.mock('../src/mmd-ammo-physics-model', () => ({
  MmdAmmoPhysicsModel: class {
    public readonly dispose = vi.fn()
    public readonly initialize = vi.fn()
    public readonly setGravity = vi.fn()
    public readonly update = vi.fn()

    public constructor() {
      mocks.instances.push(this)
    }
  },
}))

vi.mock('../src/mmd-ammo-physics-helper', () => ({
  MmdAmmoPhysicsHelper: class {},
}))

const createMMD = (): MMD => Object.assign(
  Object.create(MMD.prototype) as MMD,
  {
    mesh: {},
    pmx: {
      rigidBodies: [],
    },
    scale: 1,
    setPhysics: mocks.setPhysics,
  },
)

describe('ammo physics package', () => {
  beforeEach(() => {
    mocks.ensureAmmo.mockClear()
    mocks.getAmmo.mockClear()
    mocks.instances.length = 0
    mocks.setPhysics.mockClear()
  })

  it('exports the supported public interface', () => {
    expect(Object.keys(packageExports).sort((a, b) => a.localeCompare(b))).toEqual([
      'AmmoSimulationCore',
      'AmmoWorkerPhysicsClient',
      'createAmmoWorkerHandler',
      'createMMDAmmoWorkerPhysics',
      'createMMDAmmoWorkerPlugin',
      'initAmmo',
      'MMDAmmoPhysics',
      'MMDAmmoPlugin',
      'MMDAmmoWorkerPlugin',
    ])
  })

  it('supports explicit initialization before using the factory directly', async () => {
    await packageExports.initAmmo()

    expect(mocks.ensureAmmo).toHaveBeenCalledOnce()
  })

  it('forwards the physics lifecycle without rebuilding for render scale changes', () => {
    const mmd = createMMD()
    const physics = packageExports.MMDAmmoPhysics(mmd)
    const firstModel = mocks.instances[0]
    const gravity = new Vector3(1, -98, 2)

    physics.reset?.()
    physics.setGravity?.(gravity)
    physics.update(1 / 60)

    expect(firstModel.initialize).toHaveBeenCalledOnce()
    expect(firstModel.setGravity).toHaveBeenCalledWith(gravity)
    expect(firstModel.update).toHaveBeenCalledWith(1 / 60)

    mmd.scale = 0.1
    expect(physics.setScalar).toBeUndefined()
    expect(mocks.instances).toHaveLength(1)

    physics.dispose?.()
    expect(firstModel.dispose).toHaveBeenCalledOnce()
  })

  it('waits for Ammo before installing physics through the loader plugin', async () => {
    const mmd = createMMD()
    const plugin = packageExports.MMDAmmoPlugin({} as never)

    await plugin.afterBuild?.(mmd)

    expect(mocks.ensureAmmo).toHaveBeenCalledOnce()
    expect(mocks.setPhysics).toHaveBeenCalledWith(packageExports.MMDAmmoPhysics)
  })
})
