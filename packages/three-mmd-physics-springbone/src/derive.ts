/**
 * Derives spring bone chains and colliders from the physics data authored in a
 * PMX model, so no bone naming convention is needed. Ammo's rigid bodies and
 * joints are the reference: damping, gravity and spring stiffness are converted
 * to the equivalent Verlet parameters used by `@pixiv/three-vrm-springbone`.
 */
import type { MMD } from '@moeru/three-mmd'

import { PmxObject } from '@moeru/three-mmd'
import {
  VRMSpringBoneCollider,
  VRMSpringBoneColliderShapeCapsule,
  VRMSpringBoneColliderShapeSphere,
} from '@pixiv/three-vrm-springbone'
import { Bone, Euler, Matrix4, Quaternion, Vector3 } from 'three'

/** The fixed step the manager is advanced with. */
export const STEP = 1 / 60

const MAX_DAMPING = 0.99999

export interface DerivedCollider {
  /** Bit of the PMX collision group, and the groups it collides with. */
  collider: VRMSpringBoneCollider
  group: number
  mask: number
  /** Radius before the model scale is applied. */
  radius: number
}

export interface DerivedJoint {
  bone: Bone
  child: Bone
  dragForce: number
  group: number
  hitRadius: number
  /** Half angle in radians that the tail may swing away from its rest direction. */
  limit: number
  mask: number
  /** Stiffness for a model scale of 1. It scales with the model. */
  stiffness: number
}

const isDynamic = (body: PmxObject.RigidBody) =>
  body.physicsMode !== PmxObject.RigidBody.PhysicsMode.FollowBone

const halfExtents = (body: PmxObject.RigidBody): [number, number, number] => {
  const [x, y, z] = body.shapeSize
  switch (body.shapeType) {
    case PmxObject.RigidBody.ShapeType.Box:
      return [x, y, z]
    case PmxObject.RigidBody.ShapeType.Capsule:
      return [x, y / 2 + x, x]
    case PmxObject.RigidBody.ShapeType.Sphere:
      return [x, x, x]
  }
}

/** Squared radius of gyration around an axis through the center, perpendicular to the longest side. */
const gyrationSquared = (body: PmxObject.RigidBody): number => {
  if (body.shapeType === PmxObject.RigidBody.ShapeType.Sphere)
    return 0.4 * body.shapeSize[0] ** 2

  const squares = halfExtents(body).map(v => v * v).sort((a, b) => b - a)
  return (squares[0] + squares[1]) / 3
}

/** Bullet scales velocity by `(1 - damping) ** dt` every step. */
const dragPerStep = (damping: number) =>
  1 - (1 - Math.min(damping, MAX_DAMPING)) ** STEP

const hitRadiusOf = (body: PmxObject.RigidBody): number => {
  const sizes = halfExtents(body).filter(v => v > 0)
  return sizes.length > 0 ? Math.min(...sizes) : 0
}

const bodyToBoneMatrix = (mmd: MMD, boneIndex: number, body: PmxObject.RigidBody) => {
  const shape = new Matrix4().compose(
    new Vector3().fromArray(body.shapePosition),
    new Quaternion().setFromEuler(new Euler(
      body.shapeRotation[0],
      body.shapeRotation[1],
      body.shapeRotation[2],
      'YXZ',
    )),
    new Vector3(1, 1, 1),
  )
  return mmd.mesh.skeleton.boneInverses[boneIndex].clone()
    .multiply(mmd.mesh.bindMatrix)
    .multiply(shape)
}

/** Builds one collider per kinematic (follow-bone) rigid body. */
export const deriveColliders = (mmd: MMD): DerivedCollider[] => {
  const bones = mmd.mesh.skeleton.bones
  const derived: DerivedCollider[] = []

  for (const body of mmd.pmx.rigidBodies) {
    if (isDynamic(body) || body.boneIndex < 0 || body.boneIndex >= bones.length)
      continue
    if (body.collisionMask === 0)
      continue

    const [x, y, z] = body.shapeSize
    let radius: number
    let shape: VRMSpringBoneColliderShapeCapsule | VRMSpringBoneColliderShapeSphere
    const local = bodyToBoneMatrix(mmd, body.boneIndex, body)

    if (body.shapeType === PmxObject.RigidBody.ShapeType.Sphere) {
      radius = x
      shape = new VRMSpringBoneColliderShapeSphere({ radius })
    }
    else if (body.shapeType === PmxObject.RigidBody.ShapeType.Capsule) {
      radius = x
      shape = new VRMSpringBoneColliderShapeCapsule({
        offset: new Vector3(0, -y / 2, 0),
        radius,
        tail: new Vector3(0, y / 2, 0),
      })
    }
    else {
      // A box is approximated by a capsule along its longest side.
      const axes = [x, y, z]
      const longest = axes.indexOf(Math.max(...axes))
      const others = axes.filter((_, index) => index !== longest)
      radius = Math.max(...others)
      const direction = new Vector3()
      direction.setComponent(longest, axes[longest] - radius)
      shape = new VRMSpringBoneColliderShapeCapsule({
        offset: direction.clone().negate(),
        radius,
        tail: direction,
      })
    }

    const collider = new VRMSpringBoneCollider(shape)
    local.decompose(collider.position, collider.quaternion, collider.scale)
    bones[body.boneIndex].add(collider)
    derived.push({ collider, group: body.collisionGroup, mask: body.collisionMask, radius })
  }

  return derived
}

/** The PMX joint that links a body to the body of its parent bone, not to a lateral neighbour. */
const chainJoint = (mmd: MMD, bodyIndex: number, boneIndex: number): PmxObject.Joint | undefined => {
  const { pmx } = mmd
  const joints = pmx.joints.filter(joint => joint.rigidbodyIndexB === bodyIndex)
  const parentIndex = pmx.bones[boneIndex].parentBoneIndex
  return joints.find(candidate => pmx.rigidBodies[candidate.rigidbodyIndexA]?.boneIndex === parentIndex)
    ?? joints[0]
}

/**
 * PMX limits are ranges that need not be centred on the rest pose (a skirt may
 * bend `-0.02..0.52`), so the tail may reach as far as the widest bound of any axis.
 */
const swingLimitOf = (joint: PmxObject.Joint | undefined): number => {
  if (!joint)
    return Number.POSITIVE_INFINITY

  return Math.max(...[0, 1, 2].map(axis =>
    Math.max(Math.abs(joint.rotationMin[axis]), Math.abs(joint.rotationMax[axis]))))
}

/**
 * `stiffness * STEP` is how far the tail is pulled toward its rest direction
 * each step, so a spring of angular frequency `w` needs `w^2 * length * STEP`.
 * `w^2` is the joint's rotation spring over the body's moment of inertia.
 */
const stiffnessOf = (
  mmd: MMD,
  bodyIndex: number,
  joint: PmxObject.Joint | undefined,
  child: Bone,
): number => {
  if (!joint)
    return 0

  const body = mmd.pmx.rigidBodies[bodyIndex]
  const spring = (joint.springRotation[0] + joint.springRotation[1] + joint.springRotation[2]) / 3
  const lever = new Vector3().fromArray(body.shapePosition).distanceTo(new Vector3().fromArray(joint.position))
  const inertia = Math.max(body.mass, 1e-6) * (lever ** 2 + gyrationSquared(body))

  return (spring / inertia) * child.position.length() * STEP
}

/** Builds one joint per dynamic rigid body whose bone has a child to act as the tail. */
export const deriveJoints = (mmd: MMD): DerivedJoint[] => {
  const { pmx } = mmd
  const bones = mmd.mesh.skeleton.bones
  const bodyByBone = new Map<number, number>()
  pmx.rigidBodies.forEach((body, index) => {
    const attached = body.boneIndex >= 0 && body.boneIndex < bones.length
    if (isDynamic(body) && attached && !bodyByBone.has(body.boneIndex))
      bodyByBone.set(body.boneIndex, index)
  })

  const boneIndexOf = new Map(bones.map((bone, index) => [bone, index]))
  const derived: DerivedJoint[] = []

  for (const [boneIndex, bodyIndex] of bodyByBone) {
    const bone = bones[boneIndex]
    const body = pmx.rigidBodies[bodyIndex]

    // Prefer a child that is simulated too, so the chain follows the PMX.
    const children = bone.children.filter((child): child is Bone => child instanceof Bone)
    const child = children.find(candidate => bodyByBone.has(boneIndexOf.get(candidate)!)) ?? children.at(0)
    if (!child)
      continue

    derived.push({
      bone,
      child,
      dragForce: Math.min(0.9, dragPerStep(body.angularDamping)),
      group: body.collisionGroup,
      hitRadius: hitRadiusOf(body),
      limit: swingLimitOf(chainJoint(mmd, bodyIndex, boneIndex)),
      mask: body.collisionMask,
      stiffness: stiffnessOf(mmd, bodyIndex, chainJoint(mmd, bodyIndex, boneIndex), child),
    })
  }

  return derived
}
