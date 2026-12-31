import type Ammo from 'ammojs-typed'

export type AmmoModule = typeof Ammo

const ammoState: {
  initialization?: Promise<AmmoModule>
  initialized?: AmmoModule
} = {}

const isInitialized = (value: AmmoModule): boolean =>
  typeof value.btDiscreteDynamicsWorld === 'function'

export const ensureAmmo = async (): Promise<AmmoModule> => {
  if (ammoState.initialized)
    return ammoState.initialized

  ammoState.initialization ??= import('ammojs-typed')
    .then(async ({ default: AmmoFactory }) => {
      const ammo = isInitialized(AmmoFactory)
        ? AmmoFactory
        : await AmmoFactory.bind(AmmoFactory)(AmmoFactory)
      ammoState.initialized = ammo
      return ammo
    })

  return ammoState.initialization
}

export const getAmmo = (): AmmoModule => {
  if (ammoState.initialized)
    return ammoState.initialized

  throw new Error(
    'MMDAmmoPhysics: Ammo is not initialized. Register MMDAmmoPlugin on MMDLoader so initialization can finish before the model is built.',
  )
}
