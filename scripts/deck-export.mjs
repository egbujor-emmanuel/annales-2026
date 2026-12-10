// Exports the pitch deck (deck/index.html) to deck/annales-deck.pdf and one PNG per slide (deck/slides/NN.png).
// usage: node scripts/deck-export.mjs
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const deck = join(dirname(fileURLToPath(import.meta.url)), '..', 'deck')
mkdirSync(join(deck, 'slides'), { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1980, height: 1100 } })
await page.goto(pathToFileURL(join(deck, 'index.html')).href, { waitUntil: 'load' })
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(800)
const slides = await page.$$('.slide')
for (let i = 0; i < slides.length; i++) await slides[i].screenshot({ path: join(deck, 'slides', `${String(i + 1).padStart(2, '0')}.png`) })
await page.emulateMedia({ media: 'print' })
await page.pdf({ path: join(deck, 'annales-deck.pdf'), width: '1920px', height: '1080px', printBackground: true })
console.log('slides', slides.length)
await browser.close()
