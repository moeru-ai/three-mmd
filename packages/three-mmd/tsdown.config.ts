import { defineConfig } from 'tsdown'

export default defineConfig({
  deps: { dts: { alwaysBundle: [/^babylon-mmd\//] } },
  dts: { tsc: { build: true } },
  entry: {
    'index': './src/index.ts',
    'materials/index': './src/materials/index.ts',
    'materials/physical': './src/materials/physical/index.ts',
    'materials/toon': './src/materials/toon/index.ts',
    'materials/toon-node': './src/materials/toon-node/index.ts',
  },
  fixedExtension: false,
})
