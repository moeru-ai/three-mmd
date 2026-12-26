# Animations and poses

`VMDLoader` parses `.vmd` motion and camera files into `VmdObject`, which `buildAnimation()` and `buildCameraAnimation()` turn into standard Three.js `AnimationClip`s.
`VPDLoader` parses Shift-JIS `.vpd` pose files for `applyVPD()`.

## Play a VMD animation

```ts
import type { MMD } from '@moeru/three-mmd'

declare const mmd: MMD
// ---cut---
import { buildAnimation, VMDLoader } from '@moeru/three-mmd'
import { AnimationMixer, Timer } from 'three'

const vmd = await new VMDLoader().loadAsync('/motions/wavefile_v2.vmd')
const clip = buildAnimation(vmd, mmd.mesh)

const mixer = new AnimationMixer(mmd.mesh)
mixer.clipAction(clip).play()

const timer = new Timer()
export const update = () => {
  timer.update()
  mmd.updateWithMixer(timer.getDelta(), mixer)
}
```

`buildAnimation()` builds bone tracks, morph tracks, and VMD property tracks (per-frame IK enable states and model visibility in `clip.userData.propertyTrack`).
`updateWithMixer()` evaluates those property tracks automatically each frame.

## Cross-fade between animations

Keep one `AnimationAction` per clip on the same `AnimationMixer` and cross-fade with standard Three.js:

```ts
import type { MMD } from '@moeru/three-mmd'
import type { AnimationMixer } from 'three'

declare const mmd: MMD
declare const mixer: AnimationMixer
// ---cut---
import { buildAnimation, VMDLoader } from '@moeru/three-mmd'
import { LoopOnce, LoopRepeat } from 'three'

const loader = new VMDLoader()
const loadAction = async (url: string) =>
  mixer.clipAction(buildAnimation(await loader.loadAsync(url), mmd.mesh))

const idle = await loadAction('/motions/idle.vmd')
const greet = await loadAction('/motions/greet.vmd')
idle.setLoop(LoopRepeat, Infinity).play()

export const playOnce = (next: typeof greet, seconds = 0.3) => {
  next.reset().setLoop(LoopOnce, 1)
  next.clampWhenFinished = true
  next.play()
  idle.crossFadeTo(next, seconds, false)

  const back = (event: { action: typeof greet }) => {
    if (event.action !== next)
      return
    mixer.removeEventListener('finished', back)
    idle.reset().play()
    next.crossFadeTo(idle, seconds, false)
  }
  mixer.addEventListener('finished', back)
}
```

Physics keeps simulating across the blend without a reset.
If you seek the mixer to a new time, call `mmd.physics?.reset?.()` so rigid bodies snap to the new pose.

## Coordinate models, camera, and audio

`MMDAnimationManager` owns one `AnimationMixer` per model and coordinates an optional camera animation and audio source on a single `update(delta)` call:

```ts
import type { MMD } from '@moeru/three-mmd'
import type { Audio, PerspectiveCamera } from 'three'

declare const firstMMD: MMD
declare const secondMMD: MMD
declare const camera: PerspectiveCamera
declare const audio: Audio
// ---cut---
import {
  buildAnimation,
  buildCameraAnimation,
  MMDAnimationManager,
  VMDLoader,
} from '@moeru/three-mmd'

const vmdLoader = new VMDLoader()
const [firstVmd, secondVmd, cameraVmd] = await Promise.all([
  vmdLoader.loadAsync('/motions/miku.vmd'),
  vmdLoader.loadAsync('/motions/rin.vmd'),
  vmdLoader.loadAsync('/motions/camera.vmd'),
])

const manager = new MMDAnimationManager()
manager.add(firstMMD, { animation: buildAnimation(firstVmd, firstMMD.mesh) })
manager.add(secondMMD, { animation: buildAnimation(secondVmd, secondMMD.mesh) })
manager.add(camera, { animation: buildCameraAnimation(cameraVmd) })
manager.add(audio, { delayTime: 160 / 30 })

export const update = (delta: number) => {
  manager.update(delta)
}
```

Pass `{ duration }` to `new MMDAnimationManager({ duration })` to lock all clips and audio looping to one duration in seconds.
When a skeletal animation loops or a single frame step exceeds 2 seconds, `MMDAnimationManager` resets physics automatically.
Use `manager.remove(object)` to detach one asset, or `manager.dispose()` to clean up all mixers and audio.

## Apply a static VPD pose

```ts
import type { MMD } from '@moeru/three-mmd'

declare const mmd: MMD
// ---cut---
import { applyVPD, VPDLoader } from '@moeru/three-mmd'

const vpd = await new VPDLoader().loadAsync('/poses/pose.vpd')
applyVPD(mmd, vpd)
```

`applyVPD(mmd, vpd, options)` accepts `{ resetPose, grant, ik, resetPhysics }`, all defaulting to `true`.
