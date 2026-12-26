import { GLOB_MARKDOWN_CODE } from '@antfu/eslint-config'
import { defineConfig } from '@moeru/eslint-config'

export default defineConfig({
  pnpm: true,
  react: true,
}, {
  rules: {
    'sonarjs/argument-type': 'off',
    'sonarjs/aws-restricted-ip-admin-access': 'off',
    'sonarjs/cognitive-complexity': 'off',
    'sonarjs/jsx-no-leaked-render': 'off',
    'sonarjs/no-commented-code': 'off',
  },
}, {
  files: [GLOB_MARKDOWN_CODE],
  rules: {
    // Twoslash preludes declare sample context before `// ---cut---`.
    'import/first': 'off',
  },
}, {
  ignores: [
    'examples/playground/src/router.ts',
    '.agents',
  ],
})
