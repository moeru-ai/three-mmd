import type { DefaultTheme, MarkdownRenderer, TransformContext } from 'vitepress'

import llmstxt from 'vitepress-plugin-llms'

import { GitChangelog, GitChangelogMarkdownSection } from '@nolebase/vitepress-plugin-git-changelog/vite'
import { InlineLinkPreviewElementTransform } from '@nolebase/vitepress-plugin-inline-link-preview/markdown-it'
import { transformHeadMeta } from '@nolebase/vitepress-plugin-meta/vitepress'
import { transformerTwoslash } from '@shikijs/vitepress-twoslash'
import { defineConfig } from 'vitepress'

const sidebar: DefaultTheme.SidebarItem[] = [
  {
    items: [
      { link: '/getting-started', text: 'Getting started' },
    ],
    text: 'Start',
  },
  {
    items: [
      { link: '/loading', text: 'Models and loader plugins' },
      { link: '/animation', text: 'Animations and poses' },
      { link: '/runtime', text: 'Runtime, morphs, and pose overrides' },
      { link: '/materials', text: 'Materials and WebGPU' },
      { link: '/physics', text: 'Physics' },
    ],
    text: 'Guide',
  },
]

const srcExclude = ['research/**']

export default defineConfig({
  cleanUrls: true,
  description: 'Load, animate, shade, and simulate MikuMikuDance (MMD) models in Three.js.',
  head: [
    ['link', { href: 'https://github.com/moeru-ai.png', rel: 'icon', type: 'image/png' }],
  ],
  markdown: {
    codeTransformers: [
      transformerTwoslash({
        explicitTrigger: false,
        twoslashOptions: {
          compilerOptions: {
            types: ['node'],
          },
        },
      }),
    ],
    config: (md: MarkdownRenderer) => {
      md.use(InlineLinkPreviewElementTransform)
    },
    languages: ['js', 'jsx', 'ts', 'tsx', 'sh', 'bash', 'shell', 'json'],
  },
  srcExclude,
  themeConfig: {
    editLink: {
      pattern: 'https://github.com/moeru-ai/three-mmd/edit/main/docs/:path',
      text: 'Suggest changes to this page',
    },
    logo: 'https://github.com/moeru-ai.png',
    nav: [
      { link: '/getting-started', text: 'Getting started' },
      { link: '/loading', text: 'Guide' },
      { link: '/physics', text: 'Physics' },
    ],
    search: { provider: 'local' },
    sidebar,
    socialLinks: [
      { icon: 'github', link: 'https://github.com/moeru-ai/three-mmd' },
    ],
  },
  title: 'three-mmd',
  transformHead: async (context: TransformContext) =>
    await transformHeadMeta()([...context.head], context) ?? [],
  vite: {
    optimizeDeps: {
      exclude: ['@nolebase/vitepress-plugin-inline-link-preview/client'],
    },
    plugins: [
      llmstxt({ excludeIndexPage: false, ignoreFiles: srcExclude }),
      GitChangelog({
        include: ['**/*.md', '!research/**'],
        repoURL: () => 'https://github.com/moeru-ai/three-mmd',
      }),
      GitChangelogMarkdownSection(),
    ],
    ssr: {
      noExternal: [
        '@nolebase/vitepress-plugin-git-changelog',
        '@nolebase/vitepress-plugin-highlight-targeted-heading',
        '@nolebase/vitepress-plugin-inline-link-preview',
      ],
    },
  },
})
