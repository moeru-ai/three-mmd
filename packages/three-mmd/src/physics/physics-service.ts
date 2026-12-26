import type { Vector3 } from 'three'

import type { MMD } from '../utils/mmd'

export type PhysicsFactory = (mmd: MMD) => PhysicsService

export interface PhysicsService {
  /** Whether this service drives PMX bones and activates physics-aware IK. */
  affectsIK?: boolean
  createHelper: <T>() => T
  dispose?: () => void
  reset?: () => void
  setGravity?: (gravity: Vector3) => void
  setScalar?: (scale: number) => void
  update: (delta: number) => void
  /**
   * Settles the bodies for `frames` steps at the current pose. Services that
   * step asynchronously implement it; others are warmed up by repeated updates.
   */
  warmup?: (frames: number) => void
}
