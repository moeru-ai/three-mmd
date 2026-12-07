import type { VRMSpringBoneJoint } from '@pixiv/three-vrm-springbone'

import { Matrix4, Vector3 } from 'three'

/** Wider limits behave like no limit, as PMX uses large ranges to leave a joint free. */
const FREE = Math.PI / 2 * 0.9

const origin = new Vector3()
const direction = new Vector3()
const axis = new Vector3()
const rest = new Matrix4()
const restInverse = new Matrix4()

const read = <T>(joint: VRMSpringBoneJoint, key: string) => Reflect.get(joint, key) as T

/**
 * VRM spring bones have no joint limits, but PMX joints do. This keeps the
 * tail within `limit` radians of its rest direction by clamping it right after
 * the solver's own collision step, so the clamped position becomes the state
 * the next Verlet step continues from.
 *
 * It reaches into the joint's private state, which `@pixiv/three-vrm-springbone`
 * does not expose; the package pins its version for that reason.
 */
export const limitSwing = (joint: VRMSpringBoneJoint, limit: number): void => {
  if (limit >= FREE)
    return

  const collide = (Reflect.get(joint, '_collision') as (tail: Vector3) => void).bind(joint)
  Reflect.set(joint, '_collision', (tail: Vector3) => {
    collide(tail)

    const boneAxis = read<Vector3>(joint, '_boneAxis')
    const length = read<number>(joint, '_worldSpaceBoneLength')
    const parentWorld = read<Matrix4>(joint, '_parentMatrixWorld')
    rest.multiplyMatrices(parentWorld, read<Matrix4>(joint, '_initialLocalMatrix'))
    restInverse.copy(rest).invert()

    origin.setFromMatrixPosition(rest)
    direction.copy(tail).applyMatrix4(restInverse).normalize()
    const angle = direction.angleTo(boneAxis)
    if (angle <= limit)
      return

    // Rotate the rest axis toward the tail, stopping at the limit.
    axis.crossVectors(boneAxis, direction)
    if (axis.lengthSq() < 1e-12)
      return
    axis.normalize()
    direction.copy(boneAxis).applyAxisAngle(axis, limit).transformDirection(rest)
    tail.copy(origin).addScaledVector(direction, length)
  })
}
