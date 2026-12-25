import type {
  AmmoJointDescriptor,
  AmmoRigidBodyDescriptor,
  AmmoSimulationScene,
} from '../src/ammo-simulation-core'
import type { AmmoWorkerInboundMessage, AmmoWorkerOutboundMessage } from '../src/worker-protocol'
import type {
  AmmoWorkerClientPort,
  AmmoWorkerHandlerPort,
} from '../src/worker-transport'

import { describe, expect, it, vi } from 'vitest'

import { ensureAmmo } from '../src/ammo-runtime'
import {
  AmmoSimulationCore,
} from '../src/ammo-simulation-core'
import {
  createSabBuffers,
  resolveTransportKind,
  SAB_CTRL_FLAGS,
  SAB_CTRL_SEQ_REQUEST,
  SAB_FLAG_DISPOSE,
} from '../src/worker-protocol'
import {
  AmmoWorkerHandler,
  AmmoWorkerPhysicsClient,
} from '../src/worker-transport'

const scene = (): AmmoSimulationScene => ({
  gravity: [0, -98, 0],
  joints: [] as AmmoJointDescriptor[],
  rigidBodies: [{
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
  } satisfies AmmoRigidBodyDescriptor],
})

const flush = async (rounds = 20) => {
  for (let i = 0; i < rounds; i++)
    await new Promise(resolve => setImmediate(resolve))
}

/** In-process Worker stand-in wiring a real handler to a client port. */
class MockWorkerPort implements AmmoWorkerClientPort {
  public handler: AmmoWorkerHandler
  public onmessage: ((event: { data: AmmoWorkerOutboundMessage }) => void) | null = null
  public terminated = false
  private readonly listeners: Array<(event: { data: AmmoWorkerOutboundMessage }) => void> = []

  public constructor() {
    const port: AmmoWorkerHandlerPort = {
      postMessage: (message) => {
        const event = { data: message }
        for (const listener of this.listeners)
          listener(event)
        this.onmessage?.(event)
      },
    }
    this.handler = new AmmoWorkerHandler(port)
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

describe('workerTransport', () => {
  it('resolves auto transport from cross-origin isolation', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crossOriginIsolated')
    Object.defineProperty(globalThis, 'crossOriginIsolated', {
      configurable: true,
      value: false,
    })
    try {
      expect(resolveTransportKind('auto')).toBe('postMessage')
      expect(resolveTransportKind('postMessage')).toBe('postMessage')
      if (typeof SharedArrayBuffer !== 'undefined')
        expect(resolveTransportKind('sab')).toBe('sab')
    }
    finally {
      if (descriptor)
        Object.defineProperty(globalThis, 'crossOriginIsolated', descriptor)
      else
        Reflect.deleteProperty(globalThis, 'crossOriginIsolated')
    }
  })

  it('runs the postMessage transport end to end', async () => {
    await ensureAmmo()
    const port = new MockWorkerPort()
    const client = new AmmoWorkerPhysicsClient(port, {
      bodyCount: 1,
      transport: 'postMessage',
    })
    expect(client.transportKind).toBe('postMessage')

    client.init(scene())
    client.kinematicIn[1] = 10
    client.kinematicIn[6] = 1

    let stepped = false
    for (let i = 0; i < 40; i++) {
      client.stepFrame(1 / 60)
      await flush(2)
      stepped = client.pollLatest() || stepped
    }

    expect(stepped).toBe(true)
    expect(client.latestDynamic[1]).toBeLessThan(10)

    client.dispose(true)
    expect(port.terminated).toBe(true)
  })

  it('runs the SharedArrayBuffer transport end to end', async () => {
    await ensureAmmo()
    const port = new MockWorkerPort()
    const client = new AmmoWorkerPhysicsClient(port, {
      bodyCount: 1,
      transport: 'sab',
      wakeByMessage: true,
    })
    expect(client.transportKind).toBe('sab')

    client.init(scene())
    client.kinematicIn[1] = 10
    client.kinematicIn[6] = 1

    let stepped = false
    for (let i = 0; i < 40; i++) {
      client.stepFrame(1 / 60)
      await flush(2)
      stepped = client.pollLatest() || stepped
    }

    expect(stepped).toBe(true)
    expect(client.latestDynamic[1]).toBeLessThan(10)

    client.dispose(true)
    expect(port.terminated).toBe(true)
  })

  it('falls back to postMessage when cross-origin isolated is false', async () => {
    await ensureAmmo()
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crossOriginIsolated')
    Object.defineProperty(globalThis, 'crossOriginIsolated', {
      configurable: true,
      value: false,
    })
    try {
      const port = new MockWorkerPort()
      const client = new AmmoWorkerPhysicsClient(port, {
        bodyCount: 1,
        transport: 'auto',
      })
      expect(client.transportKind).toBe('postMessage')
      client.dispose(true)
    }
    finally {
      if (descriptor)
        Object.defineProperty(globalThis, 'crossOriginIsolated', descriptor)
      else
        Reflect.deleteProperty(globalThis, 'crossOriginIsolated')
    }
  })

  it('keeps one step in flight and accumulates delta while busy', () => {
    const sent: AmmoWorkerInboundMessage[] = []
    let messageListener: ((event: { data: AmmoWorkerOutboundMessage }) => void) | undefined
    const port: AmmoWorkerClientPort = {
      addEventListener: (_type, listener) => {
        messageListener = listener
      },
      postMessage: (message) => {
        sent.push(message as AmmoWorkerInboundMessage)
      },
      terminate: vi.fn(),
    }
    const client = new AmmoWorkerPhysicsClient(port, {
      bodyCount: 1,
      transport: 'postMessage',
    })
    client.init(scene())
    sent.length = 0

    client.stepFrame(1 / 60)
    client.stepFrame(1 / 60)
    client.stepFrame(10)

    const steps = sent.filter(
      (message): message is Extract<typeof message, { type: 'ammo:step' }> =>
        message.type === 'ammo:step',
    )
    expect(steps).toHaveLength(1)
    expect(steps[0].delta).toBeCloseTo(1 / 60)

    // Complete the in-flight step.
    const dynamic = new ArrayBuffer(7 * Float32Array.BYTES_PER_ELEMENT)
    new Float32Array(dynamic)[1] = 9
    expect(messageListener).toBeDefined()
    messageListener?.({ data: { dynamic, seq: steps[0].seq, type: 'ammo:stepped' } })

    client.stepFrame(1 / 60)
    const stepsAfter = sent.filter(
      (message): message is Extract<typeof message, { type: 'ammo:step' }> =>
        message.type === 'ammo:step',
    )
    expect(stepsAfter).toHaveLength(2)
    // Accumulated delta is capped at 0.25s.
    expect(stepsAfter[1].delta).toBeLessThanOrEqual(0.25)
    expect(stepsAfter[1].delta).toBeGreaterThan(1 / 60)

    client.dispose(true)
  })

  it('handler answers a step message with a stepped reply', async () => {
    await ensureAmmo()
    const replies: AmmoWorkerOutboundMessage[] = []
    const handler = new AmmoWorkerHandler({
      postMessage: (message) => {
        replies.push(message)
      },
    })

    await handler.handleMessage({
      gravity: [0, -98, 0],
      joints: [],
      rigidBodies: scene().rigidBodies,
      type: 'ammo:init',
    })
    expect(replies.some(message => message.type === 'ammo:ready')).toBe(true)

    const kinematic = new Float32Array([0, 10, 0, 0, 0, 0, 1])
    await handler.handleMessage({
      delta: 1 / 60,
      kinematic: kinematic.buffer,
      seq: 1,
      type: 'ammo:step',
    })

    const stepped = replies.find(
      (message): message is Extract<AmmoWorkerOutboundMessage, { type: 'ammo:stepped' }> =>
        message.type === 'ammo:stepped',
    )
    expect(stepped).toBeDefined()
    const out = new Float32Array(stepped!.dynamic)
    expect(out[1]).toBeLessThanOrEqual(10)

    handler.dispose()
  })

  it('handler processes SAB requests via wake messages', async () => {
    await ensureAmmo()
    const port = new MockWorkerPort()
    const client = new AmmoWorkerPhysicsClient(port, {
      bodyCount: 1,
      transport: 'sab',
      wakeByMessage: true,
    })
    client.init(scene())
    await flush()

    client.kinematicIn[1] = 10
    client.kinematicIn[6] = 1
    client.queueGravity([0, 0, 0])
    client.stepFrame(1 / 60)
    await flush()

    expect(client.pollLatest()).toBe(true)
    // Zero gravity was applied before the step, so the body stays put.
    expect(client.latestDynamic[1]).toBeCloseTo(10, 3)

    client.dispose(true)
    expect(port.terminated).toBe(true)
  })

  it('handler can be driven with an injected core factory', async () => {
    const ammo = await ensureAmmo()
    const replies: AmmoWorkerOutboundMessage[] = []
    const handler = new AmmoWorkerHandler(
      {
        postMessage: (message) => {
          replies.push(message)
        },
      },
      {
        createCore: s => new AmmoSimulationCore(ammo, s),
      },
    )

    await handler.handleMessage({
      gravity: [0, 0, 0],
      joints: [],
      rigidBodies: scene().rigidBodies,
      type: 'ammo:init',
    })
    expect(handler.hasSab()).toBe(false)
    expect(replies.some(message => message.type === 'ammo:ready')).toBe(true)
    expect(handler.processSabRequests()).toBe(false)

    handler.dispose()
  })

  it('handler honors the SAB dispose flag and stops SAB work', async () => {
    await ensureAmmo()
    const handler = new AmmoWorkerHandler({
      postMessage: () => {},
    })
    const { handles, views } = createSabBuffers(1)
    await handler.handleMessage({
      gravity: [0, -98, 0],
      joints: [],
      rigidBodies: scene().rigidBodies,
      sab: handles,
      type: 'ammo:init',
    })
    expect(handler.isReadyForSab()).toBe(true)

    Atomics.store(views.control, SAB_CTRL_FLAGS, SAB_FLAG_DISPOSE)
    Atomics.store(views.control, SAB_CTRL_SEQ_REQUEST, 1)
    handler.processSabRequests()

    expect(handler.isDisposed()).toBe(true)
    expect(handler.isReadyForSab()).toBe(false)
    expect(handler.processSabRequests()).toBe(false)
    expect(handler.waitForSabWork(1)).toBe(false)
  })

  it('handler discards a core that finishes initializing after dispose', async () => {
    const ammo = await ensureAmmo()
    const replies: AmmoWorkerOutboundMessage[] = []
    let resolveCore: (core: AmmoSimulationCore) => void = () => {}
    const handler = new AmmoWorkerHandler(
      {
        postMessage: (message) => {
          replies.push(message)
        },
      },
      {
        createCore: async () => new Promise<AmmoSimulationCore>((resolve) => {
          resolveCore = resolve
        }),
      },
    )

    const initPromise = handler.handleMessage({
      gravity: [0, -98, 0],
      joints: [],
      rigidBodies: scene().rigidBodies,
      type: 'ammo:init',
    })
    handler.dispose()
    const lateCore = new AmmoSimulationCore(ammo, scene())
    const disposeSpy = vi.spyOn(lateCore, 'dispose')
    resolveCore(lateCore)
    await initPromise

    expect(disposeSpy).toHaveBeenCalled()
    expect(handler.isDisposed()).toBe(true)

    // Messages after dispose are ignored, not answered.
    replies.length = 0
    await handler.handleMessage({
      delta: 1 / 60,
      kinematic: new Float32Array([0, 10, 0, 0, 0, 0, 1]).buffer,
      seq: 1,
      type: 'ammo:step',
    })
    expect(replies.some(message => message.type === 'ammo:stepped')).toBe(false)
  })

  it('client recovers from ammo:error instead of stalling', () => {
    const sent: AmmoWorkerInboundMessage[] = []
    let messageListener: ((event: { data: AmmoWorkerOutboundMessage }) => void) | undefined
    const onError = vi.fn()
    const port: AmmoWorkerClientPort = {
      addEventListener: (_type, listener) => {
        messageListener = listener
      },
      postMessage: (message) => {
        sent.push(message as AmmoWorkerInboundMessage)
      },
      terminate: vi.fn(),
    }
    const client = new AmmoWorkerPhysicsClient(port, {
      bodyCount: 1,
      onError,
      transport: 'postMessage',
    })
    client.init(scene())
    sent.length = 0

    client.stepFrame(1 / 60)
    expect(sent.filter(m => m.type === 'ammo:step')).toHaveLength(1)

    messageListener?.({ data: { message: 'boom', type: 'ammo:error' } })
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'boom' }))

    // Pipeline slot was freed: the next frame dispatches again.
    client.stepFrame(1 / 60)
    expect(sent.filter(m => m.type === 'ammo:step')).toHaveLength(2)

    client.dispose(true)
  })

  it('client discards stale pre-reset results and piggybacks reset transforms', () => {
    const sent: AmmoWorkerInboundMessage[] = []
    let messageListener: ((event: { data: AmmoWorkerOutboundMessage }) => void) | undefined
    const port: AmmoWorkerClientPort = {
      addEventListener: (_type, listener) => {
        messageListener = listener
      },
      postMessage: (message) => {
        sent.push(message as AmmoWorkerInboundMessage)
      },
      terminate: vi.fn(),
    }
    const client = new AmmoWorkerPhysicsClient(port, {
      bodyCount: 1,
      transport: 'postMessage',
    })
    client.init(scene())
    sent.length = 0

    client.stepFrame(1 / 60)
    const firstSeq = (sent[0] as Extract<AmmoWorkerInboundMessage, { type: 'ammo:step' }>).seq

    const resetTransforms = new Float32Array([0, 5, 0, 0, 0, 0, 1])
    client.queueReset(resetTransforms)

    // Stale in-flight result (seq <= resetSeq): must not be applied.
    const stale = new ArrayBuffer(7 * Float32Array.BYTES_PER_ELEMENT)
    new Float32Array(stale)[1] = 9
    messageListener?.({ data: { dynamic: stale, seq: firstSeq, type: 'ammo:stepped' } })
    expect(client.latestDynamic[1]).toBe(0)
    expect(client.pollLatest()).toBe(false)

    // Next dispatch carries the reset and its transforms.
    client.stepFrame(1 / 60)
    const steps = sent.filter(
      (m): m is Extract<AmmoWorkerInboundMessage, { type: 'ammo:step' }> => m.type === 'ammo:step',
    )
    expect(steps).toHaveLength(2)
    expect(steps[1].reset).toBe(true)
    expect(new Float32Array(steps[1].resetTransforms!)[1]).toBe(5)

    const fresh = new ArrayBuffer(7 * Float32Array.BYTES_PER_ELEMENT)
    new Float32Array(fresh)[1] = 5
    messageListener?.({ data: { dynamic: fresh, seq: steps[1].seq, type: 'ammo:stepped' } })
    expect(client.latestDynamic[1]).toBe(5)

    client.dispose(true)
  })
})
