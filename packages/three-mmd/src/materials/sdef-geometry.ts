import type { BufferGeometry } from 'three'

const sdefGeometries = new WeakMap<BufferGeometry, boolean>()

/** Whether the geometry has at least one SDEF vertex. Every MMD mesh carries the attributes, zeroed when unused. */
export const geometryHasSdef = (geometry: BufferGeometry): boolean => {
  let result = sdefGeometries.get(geometry)
  if (result === undefined) {
    result = geometry.hasAttribute('mmdSdefMask') && geometry.getAttribute('mmdSdefMask').array.some(value => value !== 0)
    sdefGeometries.set(geometry, result)
  }
  return result
}
