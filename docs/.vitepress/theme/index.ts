import type { Theme } from 'vitepress'
import type { Component } from 'vue'

import TwoslashFloatingVue from '@shikijs/vitepress-twoslash/client'
import DefaultTheme from 'vitepress/theme'

import { NolebaseGitChangelogPlugin } from '@nolebase/vitepress-plugin-git-changelog/client'
import { NolebaseInlineLinkPreviewPlugin } from '@nolebase/vitepress-plugin-inline-link-preview/client'

import Layout from './Layout.vue'

import '@nolebase/vitepress-plugin-git-changelog/client/style.css'
import '@nolebase/vitepress-plugin-highlight-targeted-heading/client/style.css'
import '@nolebase/vitepress-plugin-inline-link-preview/client/style.css'
import '@shikijs/vitepress-twoslash/style.css'
import './styles.css'

export default {
  enhanceApp: (ctx) => {
    ctx.app.use(TwoslashFloatingVue)
    ctx.app.use(NolebaseGitChangelogPlugin, { commitsRelativeTime: true })
    ctx.app.use(NolebaseInlineLinkPreviewPlugin)
  },
  extends: DefaultTheme,
  Layout: Layout as Component,
} satisfies Theme
