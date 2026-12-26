# Physics

Physics is opt-in via separate plugin packages.
Register one plugin on `MMDLoader` before loading, or attach a `PhysicsFactory` afterwards with `mmd.setPhysics()`.

## Choose a backend

| Backend | Package | Runs on | Tradeoff |
| --- | --- | --- | --- |
| `MMDAmmoPlugin` | `@moeru/three-mmd-physics-ammo` | Main thread (Bullet) | Full PMX rigid-body and joint parity. |
| `MMDAmmoWorkerPlugin` | `@moeru/three-mmd-physics-ammo` | Web Worker (Bullet) | Full Bullet parity off the main thread. |
| `MMDSpringBonePlugin` | `@moeru/three-mmd-physics-springbone` | Main thread (Verlet) | Smaller and lighter, but no rigid-body-to-rigid-body contacts. |

## Ammo.js (main thread)

```sh
pnpm add @moeru/three-mmd-physics-ammo
```

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { MMDAmmoPlugin } from '@moeru/three-mmd-physics-ammo'

const mmd = await new MMDLoader()
  .register(MMDAmmoPlugin)
  .loadAsync('/models/miku_v2.pmd')

mmd.warmupPhysics()
```

To attach Ammo manually to an already-loaded `MMD`, call `await initAmmo()` before `mmd.setPhysics(MMDAmmoPhysics)`.

## Ammo.js (Web Worker)

Register `MMDAmmoWorkerPlugin` instead of `MMDAmmoPlugin`.
Each model spawns a worker and terminates it on `mmd.dispose()`.

By default (`transport: 'auto'`), it uses `SharedArrayBuffer` when cross-origin isolated and falls back to `Transferable` `postMessage` otherwise.
Use `createMMDAmmoWorkerPlugin()` to pick a transport (`'auto' | 'sab' | 'postMessage'`) or supply a custom worker factory for your bundler or CSP:

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { createMMDAmmoWorkerPlugin } from '@moeru/three-mmd-physics-ammo'

const loader = new MMDLoader().register(createMMDAmmoWorkerPlugin({
  createWorker: () => new Worker(
    new URL('@moeru/three-mmd-physics-ammo/worker', import.meta.url),
    { type: 'module' },
  ),
  transport: 'auto',
}))
```

## SpringBone

```sh
pnpm add @moeru/three-mmd-physics-springbone
```

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { MMDSpringBonePlugin } from '@moeru/three-mmd-physics-springbone'

const mmd = await new MMDLoader()
  .register(MMDSpringBonePlugin)
  .loadAsync('/models/miku_v2.pmd')

mmd.warmupPhysics()
```

SpringBone derives joints, drag, stiffness, swing limits, and sphere/capsule colliders directly from the PMX rigid bodies and joints, with no bone naming conventions or manual config.
Gravity defaults to `(0, -98, 0)` to match Ammo.

## Warmup, scaling, root motion, and reset

- **Warmup:** Call `mmd.warmupPhysics()` (default `60` frames) once after loading so hair and skirts settle before the first frame.
- **Root motion:** Moving or rotating `mmd.mesh` between frames is tracked by the physics plugins so bodies move with the model.
- **Scaling:** Call `mmd.setScalar(scale)` instead of mutating `mmd.mesh.scale` directly.
- **Gravity:** Call `mmd.physics?.setGravity?.(new Vector3(0, -98, 0))`.
- **Seeking:** Call `mmd.physics?.reset?.()` after jumping an `AnimationMixer` to a new timestamp.

## Debug helpers

Call `mmd.physics?.createHelper()` to visualize physics bodies in the scene:

```ts
import type { MMD } from '@moeru/three-mmd'
import type { SpringBoneHelpers } from '@moeru/three-mmd-physics-springbone'
import type { Object3D, Scene } from 'three'

declare const ammoMMD: MMD
declare const springMMD: MMD
declare const scene: Scene
// ---cut---
// Ammo (main thread or worker) returns an Object3D wireframe group:
const ammoHelper = ammoMMD.physics?.createHelper<Object3D>()
if (ammoHelper)
  scene.add(ammoHelper)

// SpringBone returns { colliderHelpers, jointHelpers }:
const springHelpers = springMMD.physics?.createHelper<SpringBoneHelpers>()
if (springHelpers) {
  scene.add(...springHelpers.colliderHelpers, ...springHelpers.jointHelpers)
}
```

## Custom physics backend

Implement `PhysicsFactory` and `PhysicsService` to plug in another solver, then pass it to `mmd.setPhysics()` or wrap it with `createPhysicsPlugin(name, factory)`:

```ts
import type { MMD, PhysicsFactory, PhysicsService } from '@moeru/three-mmd'
import type { Vector3 } from 'three'

import { Object3D } from 'three'

export const createNoopPhysics: PhysicsFactory = (_mmd: MMD): PhysicsService => ({
  affectsIK: false,
  createHelper: <T>() => new Object3D() as T,
  dispose: () => {},
  reset: () => {},
  setGravity: (_gravity: Vector3) => {},
  setScalar: (_scale: number) => {},
  update: (_delta: number) => {},
})
```

Set `affectsIK: true` when your backend drives PMX dynamic bones so `MMDIKSolver` leaves physics-driven chains alone.
Implement optional `warmup(frames)` if your backend steps asynchronously (such as a Web Worker).
