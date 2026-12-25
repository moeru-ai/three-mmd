# @moeru/three-mmd-physics-ammo

Ammo.js physics plugin for `@moeru/three-mmd`.

## Install

```bash
pnpm add @moeru/three-mmd @moeru/three-mmd-physics-ammo
```

## Usage

Register `MMDAmmoPlugin` before loading the model:

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { MMDAmmoPlugin } from '@moeru/three-mmd-physics-ammo'

const mmd = await new MMDLoader()
  .register(MMDAmmoPlugin)
  .loadAsync('/models/miku_v2.pmd')
```

The plugin initializes the shared Ammo runtime and installs a physics service
on the resulting `MMD`. For direct use of `MMDAmmoPhysics`, call `initAmmo()`
first.

```ts
import { initAmmo, MMDAmmoPhysics } from '@moeru/three-mmd-physics-ammo'

await initAmmo()
mmd.setPhysics(MMDAmmoPhysics)
```

## Web Worker physics

To run Ammo physics off the main thread, register `MMDAmmoWorkerPlugin` instead
of `MMDAmmoPlugin`:

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { createMMDAmmoWorkerPlugin, MMDAmmoWorkerPlugin } from '@moeru/three-mmd-physics-ammo'

// Default worker (uses SharedArrayBuffer when cross-origin isolated,
// otherwise falls back automatically to Transferable postMessage)
const mmd = await new MMDLoader()
  .register(MMDAmmoWorkerPlugin)
  .loadAsync('/models/miku_v2.pmd')

// Custom worker factory (for custom bundlers or CSP)
const customLoader = new MMDLoader().register(createMMDAmmoWorkerPlugin({
  createWorker: () => new Worker(new URL('@moeru/three-mmd-physics-ammo/worker', import.meta.url), { type: 'module' }),
}))
```

## License

[MIT](../../LICENSE.md)
