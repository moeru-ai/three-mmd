import type {
  AmmoJointDescriptor,
  AmmoRigidBodyDescriptor,
  AmmoSimulationScene,
  AmmoVec3,
} from './ammo-simulation-core'
import type {
  AmmoRootDelta,
  AmmoSabBuffers,
  AmmoSabHandles,
  AmmoWorkerInboundMessage,
  AmmoWorkerOutboundMessage,
  AmmoWorkerTransportOption,
} from './worker-protocol'

import { ensureAmmo } from './ammo-runtime'
import {
  AmmoSimulationCore,
  FLOATS_PER_BODY,
  multiplyTransforms,
} from './ammo-simulation-core'
import {
  createSabBuffers,
  resolveTransportKind,
  SAB_CMD_DELTA,
  SAB_CMD_GRAVITY,
  SAB_CMD_ROOT_POSITION,
  SAB_CMD_ROOT_QUATERNION,
  SAB_CMD_WARMUP,
  SAB_CTRL_FLAGS,
  SAB_CTRL_OUTPUT_INDEX,
  SAB_CTRL_SEQ_DONE,
  SAB_CTRL_SEQ_REQUEST,
  SAB_FLAG_DISPOSE,
  SAB_FLAG_GRAVITY,
  SAB_FLAG_RESET,
  SAB_FLAG_RESET_TRANSFORMS,
  SAB_FLAG_ROOT_MOTION,
  SAB_FLAG_STATES,
  SAB_FLAG_WARMUP,
  sabViewsFromHandles,
} from './worker-protocol'

const MAX_PENDING_DELTA = 0.25

export interface AmmoWorkerClientPort {
  addEventListener: (type: 'message', listener: (event: { data: AmmoWorkerOutboundMessage }) => void) => void
  postMessage: (message: unknown, transfer?: Transferable[]) => void
  terminate?: () => void
}

export interface AmmoWorkerPhysicsClientOptions {
  bodyCount: number
  onError?: (error: Error) => void
  transport?: AmmoWorkerTransportOption
  /**
   * Test glue for in-process mock workers, which cannot block in
   * `Atomics.wait`: also post a wake note so the mock runs SAB handling.
   * Real workers must leave this off; they are woken with `Atomics.notify`.
   */
  wakeByMessage?: boolean
}

interface PendingFrame {
  gravity?: AmmoVec3
  reset: boolean
  resetTransforms?: Float32Array
  rootDelta?: { position: [number, number, number], quaternion: [number, number, number, number] }
  states?: Uint8Array
  warmup?: number
}

const warmUp = (core: AmmoSimulationCore, frames: number, kinematic: Float32Array) => {
  const discarded = new Float32Array(kinematic.length)
  for (let i = 0; i < frames; i++)
    core.step(1 / 60, kinematic, discarded)
}

const composeRootDelta = (
  pending: PendingFrame['rootDelta'],
  next: AmmoRootDelta,
): NonNullable<PendingFrame['rootDelta']> => {
  if (!pending) {
    return {
      position: [next.position[0], next.position[1], next.position[2]],
      quaternion: [next.quaternion[0], next.quaternion[1], next.quaternion[2], next.quaternion[3]],
    }
  }

  const composed = multiplyTransforms(
    { position: [next.position[0], next.position[1], next.position[2]], quaternion: [next.quaternion[0], next.quaternion[1], next.quaternion[2], next.quaternion[3]] },
    pending,
  )
  return { position: composed.position, quaternion: composed.quaternion }
}

export interface AmmoWorkerHandlerOptions {
  createCore?: (scene: AmmoSimulationScene) => AmmoSimulationCore | Promise<AmmoSimulationCore>
}

export interface AmmoWorkerHandlerPort {
  postMessage: (message: AmmoWorkerOutboundMessage, transfer?: Transferable[]) => void
}

/**
 * Worker-side handler. Driven by `handleMessage` for the postMessage
 * transport and by `processSabRequests` / `waitForSabWork` for SAB.
 */
export class AmmoWorkerHandler {
  private core: AmmoSimulationCore | null = null
  private corePromise: null | Promise<AmmoSimulationCore> = null
  private readonly createCore: NonNullable<AmmoWorkerHandlerOptions['createCore']>
  private disposed = false
  private lastProcessedSeq = 0
  private outputIndex = 1
  private readonly port: AmmoWorkerHandlerPort
  private sab: AmmoSabBuffers | null = null
  private scene: AmmoSimulationScene | null = null

  public constructor(port: AmmoWorkerHandlerPort, options: AmmoWorkerHandlerOptions = {}) {
    this.port = port
    this.createCore = options.createCore ?? (async scene => new AmmoSimulationCore(await ensureAmmo(), scene))
  }

  public dispose() {
    if (this.disposed)
      return

    this.disposed = true
    this.sab = null
    this.core?.dispose()
    this.core = null
    this.corePromise = null
  }

  public async handleMessage(message: AmmoWorkerInboundMessage): Promise<void> {
    if (this.disposed)
      return

    try {
      switch (message.type) {
        case 'ammo:command':
          await this.handleCommand(message)
          return
        case 'ammo:init':
          this.scene = message
          if (message.sab)
            this.sab = sabViewsFromHandles(message.sab)
          await this.ensureCore()
          this.port.postMessage({ type: 'ammo:ready' })
          // A SAB frame may have been dispatched before the core was ready.
          this.processSabRequests()
          return
        case 'ammo:sab-wake':
          await this.ensureCore()
          this.processSabRequests()
          return
        case 'ammo:step':
          await this.handleStep(message)
      }
    }
    catch (error) {
      if (this.disposed)
        return

      this.postError(error)
    }
  }

  public hasSab(): boolean {
    return this.sab !== null
  }

  public isDisposed(): boolean {
    return this.disposed
  }

  public isReadyForSab(): boolean {
    return this.sab !== null && this.core !== null && !this.disposed
  }

  /** Processes the latest pending SAB request, if any. Returns true when one ran. */
  public processSabRequests(): boolean {
    if (!this.sab || !this.core || this.disposed)
      return false

    try {
      return this.processSabRequest()
    }
    catch (error) {
      this.postError(error)
      return false
    }
  }

  /**
   * Blocks (worker threads only) until a SAB request arrives or the timeout
   * elapses, then processes it. Returns true when a request ran.
   */
  public waitForSabWork(timeoutMs = 1000): boolean {
    if (!this.sab || this.disposed)
      return false

    try {
      const seen = Atomics.load(this.sab.control, SAB_CTRL_SEQ_REQUEST)
      if (seen !== this.lastProcessedSeq)
        return this.processSabRequests()

      const result = Atomics.wait(this.sab.control, SAB_CTRL_SEQ_REQUEST, seen, timeoutMs)
      // 'not-equal' means the value changed between load and wait: a request
      // is pending, so process it instead of dropping it until the timeout.
      if (result === 'ok' || result === 'not-equal')
        return this.processSabRequests()
      return false
    }
    catch (error) {
      this.postError(error)
      return false
    }
  }

  private async ensureCore(): Promise<AmmoSimulationCore> {
    if (this.disposed)
      throw new Error('AmmoWorker: handler disposed.')

    if (this.core)
      return this.core

    if (!this.scene)
      throw new Error('AmmoWorker: received a step before init.')

    this.corePromise ??= Promise.resolve(this.createCore(this.scene))
      .then((core) => {
        if (this.disposed) {
          core.dispose()
          throw new Error('AmmoWorker: handler disposed during init.')
        }

        this.core = core
        return core
      })
    return this.corePromise
  }

  private async handleCommand(
    message: Extract<AmmoWorkerInboundMessage, { type: 'ammo:command' }>,
  ) {
    if (message.command === 'dispose') {
      this.dispose()
      return
    }

    const core = await this.ensureCore()
    switch (message.command) {
      case 'commitBodyStates':
        if (message.states)
          core.commitBodyStates(Uint8Array.from(message.states))
        return
      case 'gravity':
        if (message.gravity)
          core.setGravity(message.gravity)
        return
      case 'reset':
        core.reset(message.resetTransforms ? new Float32Array(message.resetTransforms) : undefined)
    }
  }

  private async handleStep(
    message: Extract<AmmoWorkerInboundMessage, { type: 'ammo:step' }>,
  ) {
    const core = await this.ensureCore()
    const buffer = new Float32Array(message.kinematic)

    if (message.reset)
      core.reset(message.resetTransforms ? new Float32Array(message.resetTransforms) : undefined)
    if (message.gravity)
      core.setGravity(message.gravity)
    if (message.states)
      core.commitBodyStates(Uint8Array.from(message.states))
    if (message.rootDelta)
      core.followRootMotion(message.rootDelta.position, message.rootDelta.quaternion)

    if (message.warmup !== undefined)
      warmUp(core, message.warmup, buffer)

    // In and out share the transferred buffer: input is consumed by the
    // kinematic apply at the start of the step, before results are written.
    core.step(message.delta, buffer, buffer)

    this.port.postMessage(
      { dynamic: buffer.buffer, seq: message.seq, type: 'ammo:stepped' },
      [buffer.buffer],
    )
  }

  private postError(error: unknown) {
    try {
      this.port.postMessage({
        message: error instanceof Error ? error.message : String(error),
        type: 'ammo:error',
      })
    }
    catch {
      // Port already gone.
    }
  }

  private processSabRequest(): boolean {
    const sab = this.sab
    const core = this.core
    if (!sab || !core || this.disposed)
      return false

    const seq = Atomics.load(sab.control, SAB_CTRL_SEQ_REQUEST)
    if (seq === 0 || seq === this.lastProcessedSeq)
      return false

    const { commandFloats, control, kinematic, resetTransforms, states } = sab
    const flags = Atomics.load(control, SAB_CTRL_FLAGS)
    if (flags & SAB_FLAG_DISPOSE) {
      this.lastProcessedSeq = seq
      this.dispose()
      return false
    }

    try {
      if (flags & SAB_FLAG_RESET)
        core.reset((flags & SAB_FLAG_RESET_TRANSFORMS) ? resetTransforms : undefined)
      if (flags & SAB_FLAG_GRAVITY) {
        core.setGravity([
          commandFloats[SAB_CMD_GRAVITY],
          commandFloats[SAB_CMD_GRAVITY + 1],
          commandFloats[SAB_CMD_GRAVITY + 2],
        ])
      }
      if (flags & SAB_FLAG_STATES)
        core.commitBodyStates(states)
      if (flags & SAB_FLAG_ROOT_MOTION) {
        core.followRootMotion(
          [
            commandFloats[SAB_CMD_ROOT_POSITION],
            commandFloats[SAB_CMD_ROOT_POSITION + 1],
            commandFloats[SAB_CMD_ROOT_POSITION + 2],
          ],
          [
            commandFloats[SAB_CMD_ROOT_QUATERNION],
            commandFloats[SAB_CMD_ROOT_QUATERNION + 1],
            commandFloats[SAB_CMD_ROOT_QUATERNION + 2],
            commandFloats[SAB_CMD_ROOT_QUATERNION + 3],
          ],
        )
      }

      if (flags & SAB_FLAG_WARMUP)
        warmUp(core, commandFloats[SAB_CMD_WARMUP], kinematic)

      this.outputIndex = this.outputIndex === 1 ? 0 : 1
      const output = this.outputIndex === 1 ? sab.dynamicB : sab.dynamicA
      core.step(commandFloats[SAB_CMD_DELTA], kinematic, output)

      Atomics.store(control, SAB_CTRL_OUTPUT_INDEX, this.outputIndex)
      Atomics.store(control, SAB_CTRL_SEQ_DONE, seq)
      this.lastProcessedSeq = seq
      Atomics.notify(control, SAB_CTRL_SEQ_DONE)
      return true
    }
    catch (error) {
      // Mark the failing seq as processed so the SAB loop does not retry
      // the same broken request on every iteration.
      this.lastProcessedSeq = seq
      Atomics.store(control, SAB_CTRL_SEQ_DONE, seq)
      Atomics.notify(control, SAB_CTRL_SEQ_DONE)
      throw error
    }
  }
}

/**
 * Main-thread client for the Ammo worker. Non-blocking in both transports:
 * at most one step is in flight; extra deltas accumulate (capped at 0.25s)
 * and are dispatched once the previous step completes.
 */
export class AmmoWorkerPhysicsClient {
  public readonly kinematicIn: Float32Array
  public readonly latestDynamic: Float32Array
  public readonly transportKind: 'postMessage' | 'sab'

  private appliedSeq = 0
  private disposed = false
  private hasNewDynamic = false
  private inFlightSeq: null | number = null
  private minValidSeq = 0
  private readonly onError?: (error: Error) => void
  private pending: PendingFrame = { reset: false }
  private pendingDelta = 0
  private pendingHandles: AmmoSabHandles | null = null
  private readonly port: AmmoWorkerClientPort
  // Alias kept readable at discard sites; same value as minValidSeq boundary.
  private resetSeq = 0
  private sab: AmmoSabBuffers | null = null
  private seq = 0
  private transferBuffer: Float32Array
  private readonly wakeByMessage: boolean

  public constructor(port: AmmoWorkerClientPort, options: AmmoWorkerPhysicsClientOptions) {
    this.port = port
    this.transportKind = resolveTransportKind(options.transport)
    this.wakeByMessage = options.wakeByMessage ?? false
    this.onError = options.onError
    const floats = options.bodyCount * FLOATS_PER_BODY
    this.latestDynamic = new Float32Array(floats)
    this.transferBuffer = new Float32Array(floats)
    // Always main-thread-owned: the SAB kinematic buffer is only written
    // at dispatch (when no step is in flight), never read back here, so
    // the worker can never observe a torn half-updated transform.
    this.kinematicIn = new Float32Array(floats)
    if (this.transportKind === 'sab') {
      const created = createSabBuffers(options.bodyCount)
      this.sab = created.views
      // Handles are sent with the init message.
      this.pendingHandles = created.handles
    }

    const onMessage = (event: { data: AmmoWorkerOutboundMessage }) => {
      this.handleMessage(event.data)
    }
    port.addEventListener('message', onMessage)
  }

  public dispose() {
    if (this.disposed)
      return

    this.disposed = true
    // Wake a worker blocked in Atomics.wait: the queued dispose message
    // alone may not run until the wait times out.
    if (this.transportKind === 'sab' && this.sab) {
      try {
        const { control } = this.sab
        const flags = Atomics.load(control, SAB_CTRL_FLAGS)
        Atomics.store(control, SAB_CTRL_FLAGS, flags | SAB_FLAG_DISPOSE)
        this.seq += 1
        Atomics.store(control, SAB_CTRL_SEQ_REQUEST, this.seq)
        Atomics.notify(control, SAB_CTRL_SEQ_REQUEST)
      }
      catch {
        // SAB gone; the postMessage below is the fallback.
      }
    }
    try {
      const message: AmmoWorkerInboundMessage = { command: 'dispose', type: 'ammo:command' }
      this.port.postMessage(message)
    }
    catch {
      // Port already gone; termination below is the real cleanup.
    }
    this.port.terminate?.()
  }

  /** Seq of the first result that may still be applied (reset boundary). */
  public getMinValidSeq(): number {
    return this.minValidSeq
  }

  public init(scene: AmmoSimulationScene) {
    const message: AmmoWorkerInboundMessage = {
      gravity: scene.gravity ?? [0, -98, 0],
      joints: scene.joints,
      rigidBodies: scene.rigidBodies,
      type: 'ammo:init',
    }
    if (this.sab && this.pendingHandles)
      message.sab = this.pendingHandles
    this.port.postMessage(message)
  }

  /**
   * Copies a newly completed dynamic pose into `latestDynamic`.
   * Returns true when a fresh pose arrived since the last poll.
   */
  public pollLatest(): boolean {
    if (this.transportKind === 'sab' && this.sab) {
      const done = Atomics.load(this.sab.control, SAB_CTRL_SEQ_DONE)
      if (done !== this.appliedSeq && done !== 0) {
        this.appliedSeq = done
        if (this.inFlightSeq !== null && done >= this.inFlightSeq)
          this.inFlightSeq = null
        // Pre-reset in-flight result: free the pipeline but never
        // overwrite the post-reset pose.
        if (done <= this.resetSeq)
          return false
        const index = Atomics.load(this.sab.control, SAB_CTRL_OUTPUT_INDEX)
        this.latestDynamic.set(index === 1 ? this.sab.dynamicB : this.sab.dynamicA)
        return true
      }
      return false
    }

    if (this.hasNewDynamic) {
      this.hasNewDynamic = false
      return true
    }
    return false
  }

  public queueCommitBodyStates(states: Uint8Array) {
    this.pending.states = new Uint8Array(states)
    this.dispatchCommandIfIdle({ command: 'commitBodyStates', states: this.pending.states, type: 'ammo:command' })
  }

  public queueGravity(gravity: AmmoVec3) {
    this.pending.gravity = [gravity[0], gravity[1], gravity[2]]
    this.dispatchCommandIfIdle({ command: 'gravity', gravity: this.pending.gravity, type: 'ammo:command' })
  }

  public queueReset(transforms?: Float32Array) {
    // Every result for a sequence dispatched at or before this point is
    // stale once the reset lands.
    this.resetSeq = this.seq
    this.minValidSeq = this.seq + 1
    this.hasNewDynamic = false
    // The reset transforms already include the root motion so far.
    this.pending.rootDelta = undefined
    this.pending.reset = true
    this.pending.resetTransforms = transforms ? new Float32Array(transforms) : undefined
    if (transforms && this.transportKind === 'sab')
      this.kinematicIn.set(transforms)
    const message: AmmoWorkerInboundMessage = {
      command: 'reset',
      type: 'ammo:command',
    }
    if (transforms) {
      const copy = new Float32Array(transforms)
      message.resetTransforms = copy.buffer
    }
    this.dispatchCommandIfIdle(message)
  }

  /** Runs `frames` extra steps on the worker ahead of the next dispatched one. */
  public queueWarmup(frames: number) {
    this.pending.warmup = (this.pending.warmup ?? 0) + frames
  }

  /**
   * Non-blocking step dispatch. Accumulates `delta` while a step is in
   * flight instead of queueing messages. Returns true when a step was
   * dispatched. `pollLatest` frees the pipeline, so call it first.
   */
  public stepFrame(delta: number, rootDelta?: AmmoRootDelta): boolean {
    if (this.disposed)
      return false

    this.pendingDelta = Math.min(this.pendingDelta + Math.max(delta, 0), MAX_PENDING_DELTA)
    if (rootDelta)
      this.pending.rootDelta = composeRootDelta(this.pending.rootDelta, rootDelta)

    if (this.inFlightSeq !== null || this.pendingDelta <= 0)
      return false

    this.dispatch()
    return true
  }

  private dispatch() {
    const delta = this.pendingDelta
    const pending = this.pending
    this.pending = { reset: false }
    this.pendingDelta = 0
    this.seq += 1
    const seq = this.seq
    this.inFlightSeq = seq

    if (this.transportKind === 'sab' && this.sab) {
      const { commandFloats, control, states } = this.sab
      let flags = 0
      commandFloats[SAB_CMD_DELTA] = delta
      if (pending.reset)
        flags |= SAB_FLAG_RESET
      if (pending.gravity) {
        flags |= SAB_FLAG_GRAVITY
        commandFloats[SAB_CMD_GRAVITY] = pending.gravity[0]
        commandFloats[SAB_CMD_GRAVITY + 1] = pending.gravity[1]
        commandFloats[SAB_CMD_GRAVITY + 2] = pending.gravity[2]
      }
      if (pending.rootDelta) {
        flags |= SAB_FLAG_ROOT_MOTION
        commandFloats[SAB_CMD_ROOT_POSITION] = pending.rootDelta.position[0]
        commandFloats[SAB_CMD_ROOT_POSITION + 1] = pending.rootDelta.position[1]
        commandFloats[SAB_CMD_ROOT_POSITION + 2] = pending.rootDelta.position[2]
        commandFloats[SAB_CMD_ROOT_QUATERNION] = pending.rootDelta.quaternion[0]
        commandFloats[SAB_CMD_ROOT_QUATERNION + 1] = pending.rootDelta.quaternion[1]
        commandFloats[SAB_CMD_ROOT_QUATERNION + 2] = pending.rootDelta.quaternion[2]
        commandFloats[SAB_CMD_ROOT_QUATERNION + 3] = pending.rootDelta.quaternion[3]
      }
      if (pending.states) {
        flags |= SAB_FLAG_STATES
        // Fill active first so a short payload leaves no stale zeros
        // (0 would toggle bodies kinematic on the worker).
        states.fill(1)
        states.set(pending.states.subarray(0, states.length))
      }
      if (pending.reset && pending.resetTransforms) {
        flags |= SAB_FLAG_RESET_TRANSFORMS
        this.sab.resetTransforms.set(pending.resetTransforms)
      }
      if (pending.warmup !== undefined) {
        flags |= SAB_FLAG_WARMUP
        commandFloats[SAB_CMD_WARMUP] = pending.warmup
      }
      Atomics.store(control, SAB_CTRL_FLAGS, flags)
      // dispatch only runs when inFlightSeq === null, so the worker is
      // guaranteed not to be reading sab.kinematic here.
      this.sab.kinematic.set(this.kinematicIn)
      Atomics.store(control, SAB_CTRL_SEQ_REQUEST, seq)
      Atomics.notify(control, SAB_CTRL_SEQ_REQUEST)
      if (this.wakeByMessage)
        this.port.postMessage({ type: 'ammo:sab-wake' } satisfies AmmoWorkerInboundMessage)
      return
    }

    this.transferBuffer.set(this.kinematicIn)
    const message: Extract<AmmoWorkerInboundMessage, { type: 'ammo:step' }> = {
      delta,
      kinematic: this.transferBuffer.buffer as ArrayBuffer,
      seq,
      type: 'ammo:step',
    }
    if (pending.reset) {
      message.reset = true
      if (pending.resetTransforms) {
        const copy = new Float32Array(pending.resetTransforms)
        message.resetTransforms = copy.buffer
      }
    }
    if (pending.gravity)
      message.gravity = pending.gravity
    if (pending.rootDelta)
      message.rootDelta = pending.rootDelta
    if (pending.states)
      message.states = pending.states
    if (pending.warmup !== undefined)
      message.warmup = pending.warmup
    this.port.postMessage(message, [this.transferBuffer.buffer as ArrayBuffer])
  }

  private dispatchCommandIfIdle(message: AmmoWorkerInboundMessage) {
    // SAB frames carry commands as flags; postMessage can send them directly
    // when idle. While busy they stay pending and piggyback the next step.
    if (this.transportKind !== 'postMessage' || this.inFlightSeq !== null || this.disposed)
      return

    this.port.postMessage(message)
    if (message.type === 'ammo:command' && message.command === 'reset') {
      this.pending.reset = false
      this.pending.resetTransforms = undefined
    }
    if (message.type === 'ammo:command' && message.command === 'gravity')
      this.pending.gravity = undefined
    if (message.type === 'ammo:command' && message.command === 'commitBodyStates')
      this.pending.states = undefined
  }

  private handleMessage(message: AmmoWorkerOutboundMessage) {
    if (this.disposed)
      return

    if (message.type === 'ammo:error') {
      // Free the pipeline slot so the next stepFrame can dispatch again
      // instead of stalling forever on a dead in-flight seq.
      this.inFlightSeq = null
      if (this.transferBuffer.byteLength === 0 && this.kinematicIn.length > 0)
        this.transferBuffer = new Float32Array(this.kinematicIn.length)
      const error = new Error(message.message)
      if (this.onError)
        this.onError(error)
      else
        console.error(error)
      return
    }

    if (message.type === 'ammo:stepped') {
      const isStale = message.seq <= this.resetSeq
      const completesInFlight = this.inFlightSeq !== null && message.seq >= this.inFlightSeq
      if (!isStale) {
        const dynamic = new Float32Array(message.dynamic)
        this.latestDynamic.set(dynamic)
        this.hasNewDynamic = true
      }
      this.appliedSeq = message.seq
      if (completesInFlight) {
        this.inFlightSeq = null
        // The transferred buffer comes back as the next ping-pong buffer.
        this.transferBuffer = new Float32Array(message.dynamic)
      }
    }
  }
}

export const createAmmoWorkerHandler = (
  port: AmmoWorkerHandlerPort,
  options?: AmmoWorkerHandlerOptions,
): AmmoWorkerHandler => new AmmoWorkerHandler(port, options)

export type { AmmoJointDescriptor, AmmoRigidBodyDescriptor }
