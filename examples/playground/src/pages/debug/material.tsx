import type { MMD } from '@moeru/three-mmd'

import { MMDLoader } from '@moeru/three-mmd'
import { startTransition, useEffect, useState } from 'react'

import pmxUrl from '../../../../assets/げのげ式初音ミク/げのげ式初音ミク.pmx?url'

const DebugMaterial = () => {
  const [mmd, setMmd] = useState<MMD>()

  useEffect(() => {
    let active = true
    void new MMDLoader().loadAsync(pmxUrl).then((loaded) => {
      if (!active)
        return

      startTransition(() => setMmd(loaded))
    })
    return () => {
      active = false
    }
  }, [])

  if (mmd === undefined)
    return null

  return <primitive object={mmd.mesh} position={[0, -1, 0]} scale={0.1} />
}

export default DebugMaterial
