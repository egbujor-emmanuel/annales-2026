/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import netlify from '@netlify/vite-plugin'
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite'

const SCREENSHOT_ORIGIN = 'https://d33wubrfki0l68.cloudfront.net'

interface BakedDeploy {
  state: string
  created_at: string
  screenshot_url: string | null
}

/**
 * The start page's first frame is the board's LCP image, but the browser can't see it until
 * the app has run and fetched own-year.json. Emit preloads for both at build time. The first
 * frame uses the same rule as coatsFrom: the earliest ready deploy that has a screenshot.
 */
function preloadOwnYear(): Plugin {
  return {
    name: 'annales-preload-own-year',
    transformIndexHtml() {
      const tags: HtmlTagDescriptor[] = [
        { tag: 'link', attrs: { rel: 'preconnect', href: SCREENSHOT_ORIGIN, crossorigin: 'anonymous' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'preload', href: '/data/own-year.json', as: 'fetch', crossorigin: 'anonymous' }, injectTo: 'head' },
      ]
      const baked = JSON.parse(readFileSync('public/data/own-year.json', 'utf8')) as { deploys: BakedDeploy[] }
      const first = baked.deploys
        .filter((d) => d.state === 'ready' && d.screenshot_url?.startsWith(`${SCREENSHOT_ORIGIN}/`))
        .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0]
      if (first?.screenshot_url) {
        tags.push({
          tag: 'link',
          attrs: { rel: 'preload', href: first.screenshot_url, as: 'image', crossorigin: 'anonymous', fetchpriority: 'high' },
          injectTo: 'head',
        })
      }
      return tags
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), netlify(), preloadOwnYear()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'netlify/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts'],
      exclude: ['src/lib/**/*.test.ts'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
})
