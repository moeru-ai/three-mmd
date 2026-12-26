# Getting started

`@moeru/three-mmd` loads `.pmx`/`.pmd` models, `.vmd` motions, and `.vpd` poses on Three.js (`three >= 0.187.0`), backed by `babylon-mmd`'s binary parsers.

## Packages

| Package | Role |
| --- | --- |
| `@moeru/three-mmd` | Loaders (`MMDLoader`, `VMDLoader`, `VPDLoader`), `MMD` runtime, animation builders, `MMDAnimationManager`, IK/grant solvers, and WebGL/WebGPU toon materials. |
| `@moeru/three-mmd-physics-ammo` | Bullet rigid-body physics via `ammojs-typed`, on the main thread (`MMDAmmoPlugin`) or in a Web Worker (`MMDAmmoWorkerPlugin`). |
| `@moeru/three-mmd-physics-springbone` | Lightweight spring-bone physics derived from PMX rigid bodies and joints (`MMDSpringBonePlugin`). |

## Install

::: code-group

```sh [pnpm]
pnpm add three @moeru/three-mmd
pnpm add -D @types/three
```

```sh [npm]
npm install three @moeru/three-mmd
npm install -D @types/three
```

```sh [bun]
bun add three @moeru/three-mmd
bun add -d @types/three
```

:::

## Create a scene and play a VMD animation

```ts
import { buildAnimation, MMDLoader, VMDLoader } from '@moeru/three-mmd'
import {
  AmbientLight,
  AnimationMixer,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  Timer,
  WebGLRenderer,
} from 'three'

const scene = new Scene()
const camera = new PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 2000)
camera.position.set(0, 12, 30)

const renderer = new WebGLRenderer({ antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
document.body.append(renderer.domElement)

scene.add(new AmbientLight(0xFFFFFF, 1.2))
const light = new DirectionalLight(0xFFFFFF, 1.5)
light.position.set(-10, 20, 15)
scene.add(light)

const mmd = await new MMDLoader().loadAsync('/models/miku_v2.pmd')
scene.add(mmd.mesh)

const vmd = await new VMDLoader().loadAsync('/motions/wavefile_v2.vmd')
const mixer = new AnimationMixer(mmd.mesh)
mixer.clipAction(buildAnimation(vmd, mmd.mesh)).play()

const timer = new Timer()
renderer.setAnimationLoop(() => {
  timer.update()
  mmd.updateWithMixer(timer.getDelta(), mixer)
  renderer.render(scene, camera)
})
```

`mmd.updateWithMixer()` restores the previous animated pose, advances `mixer`, applies VMD IK/visibility tracks, and runs MMD IK, grants, and physics.
Do not call `mixer.update()` or `mmd.update()` separately on the same frame.

## Add physics

Install `@moeru/three-mmd-physics-ammo` (or `@moeru/three-mmd-physics-springbone`) and register its plugin before loading:

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { MMDAmmoPlugin } from '@moeru/three-mmd-physics-ammo'

const mmd = await new MMDLoader()
  .register(MMDAmmoPlugin)
  .loadAsync('/models/miku_v2.pmd')

mmd.warmupPhysics()
```

Call `mmd.warmupPhysics()` once before the first animation frame so hair and skirts settle at rest.
Call `mmd.dispose()` when unloading or switching models to release physics, geometry, materials, and textures.
