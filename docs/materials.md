# Materials and WebGPU

`three-mmd` provides two toon material classes with matching parameters, toon gradient ramps (`toonMap`), sphere maps (`sphereMap` with `'add'` or `'multiply'`), material morphs, and PMX SDEF skinning:

| Material | Import path | Renderer |
| --- | --- | --- |
| `MMDToonMaterial` | `@moeru/three-mmd/materials/toon` | `WebGLRenderer` (default) |
| `MMDToonNodeMaterial` | `@moeru/three-mmd/materials/toon-node` | `WebGPURenderer` (`three/webgpu`) |

Splitting them into subpath exports keeps WebGPU and TSL out of WebGL-only bundles.

## WebGPU (`MMDToonNodeMaterial`)

Register `MMDMaterialPlugin` before loading the model:

```ts
import { MMDLoader, MMDMaterialPlugin } from '@moeru/three-mmd'
import { MMDToonNodeMaterial } from '@moeru/three-mmd/materials/toon-node'
import { WebGPURenderer } from 'three/webgpu'

const renderer = new WebGPURenderer()
await renderer.init()

const loader = new MMDLoader().register(parser => new MMDMaterialPlugin(parser, {
  materialType: MMDToonNodeMaterial,
}))

const mmd = await loader.loadAsync('/models/miku_v2.pmd')
```

Do not mix `MMDToonNodeMaterial` and `MMDToonMaterial` on one renderer.
To run `MMDToonNodeMaterial` on WebGL 2, create `new WebGPURenderer({ forceWebGL: true })`.

## Outlines

Each material carries its PMX edge settings in `material.userData.outlineParameters` (`thickness`, `color`, `alpha`, `visible`), which Three.js's `OutlineEffect` reads directly.
Material morphs that change edge color or size update `outlineParameters` automatically during `mmd.update()`.

## Narrowing MMD materials

Use `isMMDMaterial()` from `@moeru/three-mmd/materials` to inspect or adjust `MMDMaterial` properties such as `textureAlphaMode`:

```ts
import type { MMD } from '@moeru/three-mmd'

declare const mmd: MMD
// ---cut---
import { isMMDMaterial } from '@moeru/three-mmd/materials'

const materials = Array.isArray(mmd.mesh.material)
  ? mmd.mesh.material
  : [mmd.mesh.material]

for (const material of materials) {
  if (isMMDMaterial(material)) {
    material.textureAlphaMode = 'cutout'
    material.updateAlpha()
  }
}
```
