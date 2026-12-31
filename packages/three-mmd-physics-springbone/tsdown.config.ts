import { defineConfig } from 'tsdown'

export default defineConfig({
  dts: { tsc: { build: true } },
  entry: ['./src/index.ts'],
  fixedExtension: false,
})
