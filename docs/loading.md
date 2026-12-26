# Models and loader plugins

`MMDLoader` extends Three.js's `Loader<MMD>` and supports both `.pmx` and `.pmd` files.
It detects the format from the binary header, parses it with `babylon-mmd`, builds the geometry, materials, and skeleton, and returns an `MMD` instance.

## Basic loading

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { Scene } from 'three'

const scene = new Scene()
const mmd = await new MMDLoader().loadAsync('/models/miku_v2.pmd')
scene.add(mmd.mesh)
```

`mmd.mesh` is a standard Three.js `SkinnedMesh`.
`mmd.pmx` holds the parsed `PmxObject` (bones, morphs, materials, rigid bodies, and joints).

## LoadingManager and resource paths

Pass a `LoadingManager` to track texture loading or rewrite URLs.
Use `setPath()` for the model directory and `setResourcePath()` when textures live elsewhere:

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { LoadingManager } from 'three'

const manager = new LoadingManager()
manager.onLoad = () => {
  console.log('Model and textures loaded.')
}

const loader = new MMDLoader(manager)
  .setPath('/models/miku/')
  .setResourcePath('/models/miku/textures/')

const mmd = await loader.loadAsync('miku.pmx')
```

Without `resourcePath`, textures resolve relative to the model URL.

## Scale and dispose

PMX models are authored in MMD units (about 10 units per meter).
Scale via `mmd.setScalar()` instead of mutating `mmd.mesh.scale` directly so the attached physics service scales its gravity and colliders to match:

```ts
import type { MMD } from '@moeru/three-mmd'
import type { Scene } from 'three'

declare const mmd: MMD
declare const scene: Scene
// ---cut---
mmd.setScalar(0.1)

// When switching or removing the model:
scene.remove(mmd.mesh)
mmd.dispose()
```

`mmd.dispose()` frees the physics service, `BufferGeometry`, `Skeleton`, custom depth/distance materials, every material on the mesh, and every texture they reference.
Calling it more than once is a no-op.

## Loader plugins

Register plugins with `loader.register(factory)` and remove them with `loader.unregister(factory)`.
A plugin factory receives `{ manager, resourcePath }` and returns an `MMDLoaderPlugin`:

```ts
import type { MMDLoaderPluginFactory } from '@moeru/three-mmd'

export const logBonesPlugin: MMDLoaderPluginFactory = () => ({
  afterBuild: (mmd) => {
    console.log(`Built ${mmd.mesh.skeleton.bones.length} bones.`)
  },
  afterParse: (pmx) => {
    console.log(`Parsed ${pmx.header.modelName}.`)
  },
  name: 'log-bones',
})
```

Hooks run in this order during `load()` / `loadAsync()`:

1. Parse the `.pmx` or `.pmd` buffer into a `PmxObject` and run post-parse normalization.
2. Run `afterParse(pmx)` in registration order. Returning a `PmxObject` replaces `pmx` for later plugins and assembly.
3. Assemble geometry, materials (using `materialType` if a material plugin is registered), skeleton, and `MMD`.
4. Run `afterBuild(mmd)` in registration order.

Plugins are deduplicated by `name` (the last registered plugin with the same name wins).
Only one plugin may provide `materialType`; registering two material plugins throws during load.

For a synchronous `PhysicsFactory`, `createPhysicsPlugin(name, factory)` builds a loader plugin that installs physics in `afterBuild`.
