import type { PhysicsFactory } from '@moeru/three-mmd'

import { createPhysicsPlugin } from '@moeru/three-mmd'
import {
  VRMSpringBoneColliderHelper,
  VRMSpringBoneColliderShapeCapsule,
  VRMSpringBoneColliderShapeSphere,
  VRMSpringBoneJoint,
  VRMSpringBoneJointHelper,
  VRMSpringBoneManager,
} from '@pixiv/three-vrm-springbone'
import { Quaternion, Vector3 } from 'three'

import { name } from '../package.json'
import { deriveColliders, deriveJoints, STEP } from './derive'
import { limitSwing } from './limit-swing'

export interface SpringBoneHelpers {
  colliderHelpers: VRMSpringBoneColliderHelper[]
  jointHelpers: VRMSpringBoneJointHelper[]
}

/**
 * Spring bone physics derived from the PMX rigid bodies and joints: the
 * simulated bones, their damping, gravity, stiffness and colliders all come
 * from the model. It is a lighter alternative to the Ammo backend.
 */
export const MMDSpringBonePhysics: PhysicsFactory = (mmd) => {
  let manager = new VRMSpringBoneManager()
  const gravity = new Vector3(0, -98, 0)
  let modelScale = mmd.scale
  let accumulator = 0
  let hasPose = false

  mmd.mesh.updateMatrixWorld(true)
  const colliders = deriveColliders(mmd)
  const derived = deriveJoints(mmd)

  const joints = derived.map((spec) => {
    const joint = new VRMSpringBoneJoint(spec.bone, spec.child, {
      dragForce: spec.dragForce,
      hitRadius: spec.hitRadius,
      stiffness: spec.stiffness,
    })
    // The joint freezes the bone's local matrix; the rest of the pipeline (IK, grants) must keep recomposing it.
    spec.bone.matrixAutoUpdate = true
    limitSwing(joint, spec.limit)
    // Like Bullet, a pair collides only when each side accepts the other's group.
    joint.colliderGroups = [{
      colliders: colliders
        .filter(({ group, mask }) => (spec.mask & (1 << group)) !== 0 && (mask & (1 << spec.group)) !== 0)
        .map(({ collider }) => collider),
    }]
    return joint
  })
  joints.forEach(joint => manager.addJoint(joint))

  const pose = joints.map(() => new Quaternion())

  const applyScale = () => {
    const magnitude = gravity.length() * modelScale
    const direction = magnitude > 0 ? gravity.clone().normalize() : new Vector3(0, -1, 0)

    joints.forEach((joint, index) => {
      const spec = derived[index]
      joint.settings.hitRadius = spec.hitRadius * modelScale
      joint.settings.gravityDir.copy(direction)
      // The Verlet step adds `gravityPower * STEP` of distance, an acceleration times STEP squared.
      joint.settings.gravityPower = magnitude * STEP
      joint.settings.stiffness = spec.stiffness * modelScale
    })

    colliders.forEach(({ collider, radius }) => {
      const shape = collider.shape
      if (shape instanceof VRMSpringBoneColliderShapeSphere || shape instanceof VRMSpringBoneColliderShapeCapsule)
        shape.radius = radius * modelScale
    })
  }

  applyScale()
  mmd.mesh.updateMatrixWorld(true)
  manager.setInitState()

  return {
    // Chains driven by PMX rigid bodies are simulated here, so IK must leave them alone.
    affectsIK: true,
    createHelper: <T>() => ({
      colliderHelpers: colliders.map(({ collider }) => new VRMSpringBoneColliderHelper(collider)),
      jointHelpers: joints.map(joint => new VRMSpringBoneJointHelper(joint)),
    }) as T,

    dispose: () => {
      colliders.forEach(({ collider }) => collider.parent?.remove(collider))
      joints.forEach(joint => manager.deleteJoint(joint))
      manager = new VRMSpringBoneManager()
      colliders.length = 0
      joints.length = 0
      accumulator = 0
    },

    reset: () => {
      accumulator = 0
      hasPose = false
      manager.reset()
    },

    setGravity: (value: Vector3) => {
      gravity.copy(value)
      applyScale()
    },

    // https://github.com/pixiv/three-vrm/blob/dev/guides/spring-bones-on-scaled-models.md
    setScalar: (scale: number) => {
      modelScale = scale
      applyScale()
      mmd.mesh.updateMatrixWorld(true)
      accumulator = 0
      hasPose = false
      manager.setInitState()
    },

    update: (delta: number) => {
      // Keep the Verlet integration stable when the render loop stalls.
      if (delta > 0)
        accumulator += Math.min(delta, 0.1)

      // Between fixed steps (high refresh rates, a paused clock) the bones have
      // been restored to the animated pose, so put the simulated one back.
      if (accumulator < STEP) {
        if (hasPose)
          joints.forEach((joint, index) => joint.bone.quaternion.copy(pose[index]))
        return
      }

      while (accumulator >= STEP) {
        manager.update(STEP)
        accumulator -= STEP
      }
      joints.forEach((joint, index) => pose[index].copy(joint.bone.quaternion))
      hasPose = true
    },
  }
}

export const MMDSpringBonePlugin = createPhysicsPlugin(
  name,
  MMDSpringBonePhysics,
)
