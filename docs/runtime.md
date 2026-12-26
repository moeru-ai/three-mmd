# Runtime, morphs, and pose overrides

## Frame evaluation order

`mmd.updateWithMixer(delta, mixer, options)` runs these steps each frame:

1. `mmd.beforeUpdate()` restores the bone pose sampled by the mixer on the previous frame and resets temporary solver state.
2. `mixer.update(delta)` advances keyframed bone transforms and morph weights.
3. `mmd.updateAnimation(mixer)` applies VMD property tracks (IK enable/disable flags and model visibility).
4. `mmd.beforePhysics(options)` evaluates material morphs, UV morphs, fixed-axis limits, bone morphs, and pre-physics grants and IK, while caching the animated pose for the next frame.
5. `mmd.physics?.update(delta)` steps physics (unless `options.physics === false`).
6. `mmd.afterPhysics(options)` evaluates post-physics grants and IK (`TransformAfterPhysics`).

If your app updates `AnimationMixer` elsewhere, mirror this order directly instead of calling `updateWithMixer()`:

```ts
import type { MMD } from '@moeru/three-mmd'
import type { AnimationMixer } from 'three'

declare const mmd: MMD
declare const mixer: AnimationMixer
declare const delta: number
// ---cut---
mmd.beforeUpdate()
mixer.update(delta)
mmd.updateAnimation(mixer)
mmd.update(delta)
```

Pass `MMDUpdateOptions` (`{ grant?: boolean, ik?: boolean, physics?: boolean }`, all default `true`) to `update()` or `updateWithMixer()` to disable parts of the solver pipeline for a frame.

## Morphs

Every PMX morph keeps its slot in `mmd.mesh.morphTargetDictionary` and `mmd.mesh.morphTargetInfluences`:

```ts
import type { MMD } from '@moeru/three-mmd'

declare const mmd: MMD
// ---cut---
const index = mmd.mesh.morphTargetDictionary?.['まばたき']
if (index !== undefined)
  mmd.mesh.morphTargetInfluences![index] = 1
```

| Morph type | How it is evaluated |
| --- | --- |
| Vertex | GPU `morphAttributes.position`. Only vertex-bearing morphs allocate GPU target buffers. |
| Bone | Applied in `beforePhysics()` before grants and IK. |
| Material | Applied in `beforePhysics()` on `MMDMaterial` instances (diffuse, specular, ambient, opacity, edge color/size, texture tints). |
| UV | Applied in `beforePhysics()` to the mesh UV buffer. |
| Group | Recursively expands into its child vertex, bone, material, and UV morphs. |

Flip and impulse morphs are not evaluated yet.

Vertex morph weights written after `update()` render immediately on the current frame.
Bone, material, and UV morphs are evaluated inside `beforePhysics()`, so weights written after `update()` take effect on the next update (or call `mmd.update(0, { physics: false })` to apply them immediately).

## Overriding the pose after update

For gaze tracking, head look-at, or lip sync, write bone rotations and morph weights **after** `updateWithMixer()` each frame so they win over VMD keyframes:

```ts
import type { MMD } from '@moeru/three-mmd'
import type { AnimationMixer } from 'three'

declare const mmd: MMD
declare const mixer: AnimationMixer
declare const delta: number
declare const yaw: number
declare const pitch: number
// ---cut---
mmd.updateWithMixer(delta, mixer)

const leftEye = mmd.mesh.skeleton.bones.find(b => b.name === '左目')
const rightEye = mmd.mesh.skeleton.bones.find(b => b.name === '右目')
if (leftEye && rightEye) {
  leftEye.rotation.set(pitch, yaw, 0)
  rightEye.rotation.set(pitch, yaw, 0)
}
```

The next `updateWithMixer()` restores the animated pose first, so overrides never accumulate.
Rotate the real eye bones (`左目` and `右目`) instead of `両目`, because `両目` drives the eyes through a grant solved inside `updateWithMixer()`.

## IK debug helper

Add `MMDIKHelper` to visualize IK targets, effectors, link bones, and chains:

```ts
import type { MMD } from '@moeru/three-mmd'
import type { Scene } from 'three'

declare const mmd: MMD
declare const scene: Scene
// ---cut---
import { MMDIKHelper } from '@moeru/three-mmd'

const ikHelper = new MMDIKHelper(mmd.mesh, mmd.pmx)
scene.add(ikHelper)
```
