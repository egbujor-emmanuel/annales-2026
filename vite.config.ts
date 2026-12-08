/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import netlify from '@netlify/vite-plugin'
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite'


interface BakedFrame {
  image: string
}

/**
 * The start page's first frame is its LCP image, but the browser can't see it until the app has
 * run and fetched public-year.json. Emit preloads for both at build time.
 */
function preloadPublicYear(): Plugin {
  return {
    name: 'annales-preload-public-year',
    transformIndexHtml() {
      const tags: HtmlTagDescriptor[] = [
        { tag: 'link', attrs: { rel: 'preload', href: '/data/public-year.json', as: 'fetch', crossorigin: 'anonymous' }, injectTo: 'head' },
      ]
      const baked = JSON.parse(readFileSync('public/data/public-year.json', 'utf8')) as { frames: BakedFrame[] }
      const first = baked.frames[0]
      if (first?.image.startsWith('/reel/')) {
        tags.push({
          tag: 'link',
          attrs: { rel: 'preload', href: first.image, as: 'image', crossorigin: 'anonymous', fetchpriority: 'high' },
          injectTo: 'head',
        })
      }
      return tags
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), netlify(), preloadPublicYear()],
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
