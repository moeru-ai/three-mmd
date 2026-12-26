import type { MMDLoaderPluginFactory } from '@moeru/three-mmd'

import { MMDLoader } from '@moeru/three-mmd'
import { MMDAmmoPlugin } from '@moeru/three-mmd-physics-ammo'
import { MMDSpringBonePlugin } from '@moeru/three-mmd-physics-springbone'
import { useLoader } from '@react-three/fiber'
import { useControls } from 'leva'
import { useEffect, useMemo } from 'react'

export const useMMDWithDebug = (pmxUrl: string) => {
  const { physics } = useControls('Loader', {
    physics: {
      label: 'Physics',
      options: {
        Ammo: 'ammo',
        Off: 'off',
        SpringBone: 'spring-bone',
      },
      value: 'ammo',
    },
  })

  const PhysicsPlugin = useMemo(() => {
    if (physics === 'ammo')
      return MMDAmmoPlugin
    else if (physics === 'spring-bone')
      return MMDSpringBonePlugin
    else
      // eslint-disable-next-line ts/no-unnecessary-type-assertion
      return (() => () => ({ name: 'off' })) as MMDLoaderPluginFactory
  }, [physics])

  useEffect(() => useLoader.clear(MMDLoader, pmxUrl), [pmxUrl, PhysicsPlugin])

  return useLoader(MMDLoader, pmxUrl, loader => loader.register(PhysicsPlugin))
}
