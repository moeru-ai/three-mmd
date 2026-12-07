# @moeru/three-mmd-physics-springbone

Spring bone physics plugin for `@moeru/three-mmd`, powered by
`@pixiv/three-vrm-springbone`.

## Install

```bash
pnpm add @moeru/three-mmd @moeru/three-mmd-physics-springbone
```

## Usage

Register `MMDSpringBonePlugin` before loading the model:

```ts
import { MMDLoader } from '@moeru/three-mmd'
import { MMDSpringBonePlugin } from '@moeru/three-mmd-physics-springbone'

const mmd = await new MMDLoader()
  .register(MMDSpringBonePlugin)
  .loadAsync('/models/miku_v2.pmd')
```

Everything is derived from the physics authored in the PMX, so there is
nothing to configure and no bone naming convention is needed:

- every bone with a dynamic rigid body (and a child bone) becomes a spring joint;
- the rigid body's angular damping, mass and shape, and the joint's rotation
  spring, give the joint's drag and stiffness; the world gravity matches the
  Ammo backend;
- follow-bone rigid bodies become colliders, filtered by the PMX collision
  groups and masks;
- the swing of each joint is limited by the PMX rotation limits.

Ammo is the reference: this backend is lighter, but it has no rigid-body
contacts, so hair and skirts move less like the original MMD simulation. Use
the Ammo backend when exact parity matters.

## License

[MIT](../../LICENSE.md)
