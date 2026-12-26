import type {
  AmmoJointDescriptor,
  AmmoRigidBodyDescriptor,
  AmmoVec3,
} from './ammo-simulation-core'

export type AmmoWorkerTransportKind = 'postMessage' | 'sab'
export type AmmoWorkerTransportOption = 'auto' | 'postMessage' | 'sab'

/** SAB control slots (Int32Array, accessed with Atomics). */
export const SAB_CTRL_SEQ_REQUEST = 0
export const SAB_CTRL_SEQ_DONE = 1
export const SAB_CTRL_OUTPUT_INDEX = 2
export const SAB_CTRL_FLAGS = 3
export const SAB_CTRL_LENGTH = 8

/** SAB command flag bits, written by the main thread before bumping the request sequence. */
export const SAB_FLAG_RESET = 1
export const SAB_FLAG_GRAVITY = 2
export const SAB_FLAG_ROOT_MOTION = 4
export const SAB_FLAG_STATES = 8
export const SAB_FLAG_DISPOSE = 16
export const SAB_FLAG_RESET_TRANSFORMS = 32
export const SAB_FLAG_WARMUP = 64

/** SAB command float slots (Float32Array). */
export const SAB_CMD_DELTA = 0
export const SAB_CMD_GRAVITY = 1
export const SAB_CMD_ROOT_POSITION = 4
export const SAB_CMD_ROOT_QUATERNION = 7
export const SAB_CMD_WARMUP = 11
export const SAB_CMD_LENGTH = 16

export interface AmmoSabBuffers {
  commandFloats: Float32Array
  control: Int32Array
  dynamicA: Float32Array
  dynamicB: Float32Array
  kinematic: Float32Array
  resetTransforms: Float32Array
  states: Uint8Array
}

/** The SharedArrayBuffers handed to the worker during init (never transferred). */
export interface AmmoSabHandles {
  commandFloats: SharedArrayBuffer
  control: SharedArrayBuffer
  dynamicA: SharedArrayBuffer
  dynamicB: SharedArrayBuffer
  kinematic: SharedArrayBuffer
  resetTransforms: SharedArrayBuffer
  states: SharedArrayBuffer
}

export const isSharedArrayBufferAvailable = (): boolean =>
  typeof SharedArrayBuffer !== 'undefined'

export const isCrossOriginIsolated = (): boolean =>
  (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true

/** Picks the transport: SAB only when available and cross-origin isolated. */
export const resolveTransportKind = (
  requested: AmmoWorkerTransportOption = 'auto',
): AmmoWorkerTransportKind => {
  if (requested === 'postMessage')
    return 'postMessage'

  if (requested === 'auto' && (!isSharedArrayBufferAvailable() || !isCrossOriginIsolated()))
    return 'postMessage'

  return isSharedArrayBufferAvailable() ? 'sab' : 'postMessage'
}

export const createSabBuffers = (bodyCount: number): { handles: AmmoSabHandles, views: AmmoSabBuffers } => {
  const floatsBytes = bodyCount * 7 * Float32Array.BYTES_PER_ELEMENT
  const handles: AmmoSabHandles = {
    commandFloats: new SharedArrayBuffer(SAB_CMD_LENGTH * Float32Array.BYTES_PER_ELEMENT),
    control: new SharedArrayBuffer(SAB_CTRL_LENGTH * Int32Array.BYTES_PER_ELEMENT),
    dynamicA: new SharedArrayBuffer(floatsBytes),
    dynamicB: new SharedArrayBuffer(floatsBytes),
    kinematic: new SharedArrayBuffer(floatsBytes),
    resetTransforms: new SharedArrayBuffer(floatsBytes),
    states: new SharedArrayBuffer(Math.max(bodyCount, 1)),
  }
  const views: AmmoSabBuffers = {
    commandFloats: new Float32Array(handles.commandFloats),
    control: new Int32Array(handles.control),
    dynamicA: new Float32Array(handles.dynamicA),
    dynamicB: new Float32Array(handles.dynamicB),
    kinematic: new Float32Array(handles.kinematic),
    resetTransforms: new Float32Array(handles.resetTransforms),
    states: new Uint8Array(handles.states),
  }
  // Bodies start active; a short/empty states payload must not read as
  // "every body toggled kinematic" (0) on the worker side.
  views.states.fill(1)
  return { handles, views }
}

export const sabViewsFromHandles = (handles: AmmoSabHandles): AmmoSabBuffers => ({
  commandFloats: new Float32Array(handles.commandFloats),
  control: new Int32Array(handles.control),
  dynamicA: new Float32Array(handles.dynamicA),
  dynamicB: new Float32Array(handles.dynamicB),
  kinematic: new Float32Array(handles.kinematic),
  resetTransforms: new Float32Array(handles.resetTransforms),
  states: new Uint8Array(handles.states),
})

export interface AmmoRootDelta {
  position: AmmoVec3
  quaternion: readonly [number, number, number, number]
}

export type AmmoWorkerInboundMessage
  = | { command: 'commitBodyStates' | 'dispose' | 'gravity' | 'reset', gravity?: AmmoVec3, resetTransforms?: ArrayBuffer, states?: ArrayLike<number>, type: 'ammo:command' }
    | {
      delta: number
      gravity?: AmmoVec3
      kinematic: ArrayBuffer
      reset?: boolean
      resetTransforms?: ArrayBuffer
      rootDelta?: AmmoRootDelta
      seq: number
      states?: ArrayLike<number>
      type: 'ammo:step'
      warmup?: number
    }
    | {
      gravity: AmmoVec3
      joints: readonly AmmoJointDescriptor[]
      rigidBodies: readonly AmmoRigidBodyDescriptor[]
      sab?: AmmoSabHandles
      type: 'ammo:init'
    }
    | { type: 'ammo:sab-wake' }

export type AmmoWorkerOutboundMessage
  = | { dynamic: ArrayBuffer, seq: number, type: 'ammo:stepped' }
    | { message: string, type: 'ammo:error' }
    | { type: 'ammo:ready' }
