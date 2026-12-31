# `@moeru/three-mmd`

Use MMD on Three.js — [Documentation](https://three-mmd.moeru.ai/)

## Packages

- [`@moeru/three-mmd`](packages/three-mmd/README.md) — core runtime and WebGL/WebGPU toon materials
- [`@moeru/three-mmd-physics-ammo`](packages/three-mmd-physics-ammo/README.md) — Ammo.js physics
- [`@moeru/three-mmd-physics-springbone`](packages/three-mmd-physics-springbone/README.md) — spring bone physics

## Install

```bash
pnpm add three @moeru/three-mmd
pnpm add -D @types/three
```

## Basic usage

```ts
import { buildAnimation, MMDLoader, VMDLoader } from '@moeru/three-mmd'
import { AnimationMixer, Timer } from 'three'

const mmd = await new MMDLoader().loadAsync('/models/miku_v2.pmd')
const vmd = await new VMDLoader().loadAsync('/motions/wavefile_v2.vmd')
const mixer = new AnimationMixer(mmd.mesh)
const timer = new Timer()

mixer.clipAction(buildAnimation(vmd, mmd.mesh)).play()

// Call this once per render frame.
const update = () => {
  timer.update()
  mmd.updateWithMixer(timer.getDelta(), mixer)
}
```

`updateWithMixer()` restores the previous animation pose, advances the mixer,
then applies MMD IK, grants, and the optional physics service. Use `update()`
directly when the mixer is managed elsewhere; do not call both methods for the
same frame.

## Overriding the pose after the update

Apps often drive eyes, the head, or morphs themselves (gaze, lip sync). Write
bone rotations and `morphTargetInfluences` **after** `updateWithMixer()` each
frame, so they win over the VMD keyframes. The next `updateWithMixer()` restores
the animated pose first, so nothing you wrote leaks into the following frame.
Rotate the real eye bones (`左目`/`右目`) rather than `両目`: `両目` reaches the
eyes through a grant, which is solved inside the update.

## Morphs

Every PMX morph keeps its slot in `mesh.morphTargetInfluences`, so a morph is
driven by name or index the same way for every type:

```ts
const index = mmd.mesh.morphTargetDictionary!['まばたき']
mmd.mesh.morphTargetInfluences![index] = 1
```

Vertex, bone, material and UV morphs (and group morphs that contain them) are
evaluated by `mmd.update()`. Bone, material and UV morphs are applied inside the
update, so weights written after it take effect on the next one. Only
vertex-bearing morphs allocate GPU position targets. Flip/impulse morphs are not
evaluated yet.

## Outlines

Each material carries its PMX edge settings in
`material.userData.outlineParameters`, which is what Three's `OutlineEffect`
reads, so `OutlineEffect` works with it as is.

## Physics

Physics is provided by separate packages. Register one plugin before loading
the model:

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { MMDAmmoPlugin } from '@moeru/three-mmd-physics-ammo'

const mmd = await new MMDLoader()
  .register(MMDAmmoPlugin)
  .loadAsync('/models/miku_v2.pmd')
```

Call `mmd.warmupPhysics()` once after loading, before the first animation, so
hair and skirts settle instead of swinging at startup. Moving or rotating the
model between frames is handled by the physics plugin; the bodies move with it.
To run Ammo physics off the main thread, register `MMDAmmoWorkerPlugin` (or
`createMMDAmmoWorkerPlugin`) instead of `MMDAmmoPlugin`. Call `mmd.dispose()`
when switching or unloading a model to free its physics, geometry, materials and
textures.

The default material backend is the WebGL `MMDToonMaterial`.

## See also

- [noname0310/babylon-mmd](https://github.com/noname0310/babylon-mmd)
- [pixiv/three-vrm](https://github.com/pixiv/three-vrm/)

## License

[MIT](LICENSE.md)

This project is based on the code from [babylon-mmd](https://github.com/noname0310/babylon-mmd),
 [three.js](https://github.com/mrdoob/three.js/tree/r171) and [three-ts-types](https://github.com/three-types/three-ts-types/tree/r171) r171.

## Sponsors

![sponsors](https://github.com/kwaa/sponsors/blob/main/public/sponsors.svg?raw=true)
