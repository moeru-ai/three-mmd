import { REVISION } from 'three'

/** Replaces a chunk of a Three.js shader, failing loudly when a Three release moved it. */
export const replaceShaderSeam = (source: string, expected: string, replacement: string, name: string): string => {
  if (!source.includes(expected))
    throw new Error(`MMD material shader patch failed: missing ${name} (Three r${REVISION}).`)

  return source.replace(expected, replacement)
}
