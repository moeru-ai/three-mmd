import type { AmmoRigidBodyDescriptor } from '../src/ammo-simulation-core'

import { Euler, Quaternion } from 'three'
import { describe, expect, it } from 'vitest'

import { ensureAmmo } from '../src/ammo-runtime'
import {
  AmmoSimulationCore,
  eulerYXZToQuaternion,
  rotateVector,
} from '../src/ammo-simulation-core'

const sphere = (overrides: Partial<AmmoRigidBodyDescriptor> = {}): AmmoRigidBodyDescriptor => ({
  angularDamping: 0,
  collisionGroup: 0,
  collisionMask: 0xFFFF,
  friction: 0.5,
  initialPosition: [0, 10, 0],
  initialQuaternion: [0, 0, 0, 1],
  linearDamping: 0,
  mass: 1,
  physicsMode: 1,
  repulsion: 0,
  shapePosition: [0, 10, 0],
  shapeRotation: [0, 0, 0],
  shapeSize: [1, 0, 0],
  shapeType: 0,
  ...overrides,
})

const identityKin = (count: number) => {
  const buffer = new Float32Array(count * 7)
  for (let i = 0; i < count; i++)
    buffer[i * 7 + 6] = 1
  return buffer
}

describe('ammoSimulationCore', async () => {
  const ammo = await ensureAmmo()

  it('converts YXZ Euler rotations like three.js', () => {
    const actual = eulerYXZToQuaternion([0.12, 2.77, 0.09])
    const expected = new Quaternion().setFromEuler(new Euler(0.12, 2.77, 0.09, 'YXZ'))
    expect(Math.abs(actual[0] - expected.x)).toBeLessThan(1e-7)
    expect(Math.abs(actual[1] - expected.y)).toBeLessThan(1e-7)
    expect(Math.abs(actual[2] - expected.z)).toBeLessThan(1e-7)
    expect(Math.abs(actual[3] - expected.w)).toBeLessThan(1e-7)
  })

  it('rotates vectors by quaternion', () => {
    const half = Math.SQRT1_2
    const rotated = rotateVector([0, half, 0, half], [1, 0, 0])
    expect(rotated[0]).toBeCloseTo(0, 6)
    expect(rotated[1]).toBeCloseTo(0, 6)
    expect(rotated[2]).toBeCloseTo(-1, 6)
  })

  it('steps a dynamic body under gravity and writes flat transforms', () => {
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, -98, 0],
      joints: [],
      rigidBodies: [sphere()],
    })
    const kin = identityKin(1)
    const out = new Float32Array(7)

    for (let i = 0; i < 30; i++)
      core.step(1 / 60, kin, out)

    expect(out[1]).toBeLessThan(10)
    expect(out[6]).toBeCloseTo(1, 5)
    core.dispose()
  })

  it('does not fall with zero gravity', () => {
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, 0, 0],
      joints: [],
      rigidBodies: [sphere()],
    })
    const kin = identityKin(1)
    const out = new Float32Array(7)

    for (let i = 0; i < 10; i++)
      core.step(1 / 60, kin, out)

    expect(out[1]).toBeCloseTo(10, 3)
    core.dispose()
  })

  it('reset restores initial transforms', () => {
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, -98, 0],
      joints: [],
      rigidBodies: [sphere()],
    })
    const kin = identityKin(1)
    const out = new Float32Array(7)

    for (let i = 0; i < 20; i++)
      core.step(1 / 60, kin, out)
    expect(out[1]).toBeLessThan(10)

    core.reset()
    core.readTransforms(out)
    expect(out[1]).toBeCloseTo(10, 5)
    core.dispose()
  })

  it('follow-bone bodies take kinematic input transforms', () => {
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, -98, 0],
      joints: [],
      rigidBodies: [sphere({ mass: 0, physicsMode: 0 })],
    })
    const kin = identityKin(1)
    kin[0] = 3
    kin[1] = 5
    const out = new Float32Array(7)

    core.step(1 / 60, kin, out)

    expect(out[0]).toBeCloseTo(3, 5)
    expect(out[1]).toBeCloseTo(5, 5)
    core.dispose()
  })

  it('commitBodyStates toggles a dynamic body kinematic', () => {
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, -98, 0],
      joints: [],
      rigidBodies: [sphere()],
    })
    const kin = identityKin(1)
    const out = new Float32Array(7)

    core.step(1 / 60, kin, out)
    core.commitBodyStates(new Uint8Array([0]))
    kin[1] = 10
    core.step(1 / 60, kin, out)
    expect(out[1]).toBeCloseTo(10, 4)

    core.commitBodyStates(new Uint8Array([1]))
    for (let i = 0; i < 15; i++)
      core.step(1 / 60, kin, out)
    expect(out[1]).toBeLessThan(10)
    core.dispose()
  })

  it('followRootMotion carries bodies along the delta', () => {
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, 0, 0],
      joints: [],
      rigidBodies: [sphere()],
    })
    const out = new Float32Array(7)

    core.followRootMotion([5, 0, 0], [0, 0, 0, 1])
    core.readTransforms(out)

    expect(out[0]).toBeCloseTo(5, 5)
    expect(out[1]).toBeCloseTo(10, 5)
    core.dispose()
  })

  it('setGravity changes the fall direction', () => {
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, 0, 0],
      joints: [],
      rigidBodies: [sphere()],
    })
    core.setGravity([0, -98, 0])
    const kin = identityKin(1)
    const out = new Float32Array(7)

    for (let i = 0; i < 20; i++)
      core.step(1 / 60, kin, out)

    expect(out[1]).toBeLessThan(10)
    core.dispose()
  })

  it('builds joints between bodies without throwing', () => {
    const bodyA = sphere({ initialPosition: [0, 10, 0], shapePosition: [0, 10, 0] })
    const bodyB = sphere({
      initialPosition: [0, 9, 0],
      physicsMode: 1,
      shapePosition: [0, 9, 0],
    })
    const core = new AmmoSimulationCore(ammo, {
      gravity: [0, -98, 0],
      joints: [{
        position: [0, 9.5, 0],
        positionMax: [0, 0, 0],
        positionMin: [0, 0, 0],
        rigidbodyIndexA: 0,
        rigidbodyIndexB: 1,
        rotation: [0, 0, 0],
        rotationMax: [0.5, 0.5, 0.5],
        rotationMin: [-0.5, -0.5, -0.5],
        springPosition: [10, 10, 10],
        springRotation: [10, 10, 10],
      }],
      rigidBodies: [bodyA, bodyB],
    })
    const kin = identityKin(2)
    const out = new Float32Array(14)

    for (let i = 0; i < 10; i++)
      core.step(1 / 60, kin, out)

    expect(Number.isFinite(out[1])).toBe(true)
    expect(Number.isFinite(out[7 + 1])).toBe(true)
    core.dispose()
  })
})
