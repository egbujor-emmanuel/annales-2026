/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import netlify from '@netlify/vite-plugin'
import { defineConfig, type Plugin } from 'vite'


interface BakedFrame {
  image: string
}

/**
 * The start page's first frame is its LCP image, but the browser can't see it until the app has run and fetched
 * public-year.json. Both are preloaded with Link headers on "/" only (an emitted _headers file), so the other
 * routes, which share index.html, don't download them for nothing.
 */
function preloadPublicYear(): Plugin {
  return {
    name: 'annales-preload-public-year',
    apply: 'build',
    generateBundle() {
      const links = ['</data/public-year.json>; rel=preload; as=fetch; crossorigin=anonymous']
      const baked = JSON.parse(readFileSync('public/data/public-year.json', 'utf8')) as { frames: BakedFrame[] }
      const first = baked.frames[0]
      if (first?.image.startsWith('/reel/')) links.push(`<${first.image}>; rel=preload; as=image; crossorigin=anonymous; fetchpriority=high`)
      const source = ['/', ...links.map((l) => `  Link: ${l}`), ''].join('\n')
      this.emitFile({ type: 'asset', fileName: '_headers', source })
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
