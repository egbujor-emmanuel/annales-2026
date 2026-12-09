// Scrolls /year like a visitor, replaying a recorded account, and saves one screenshot per step.
// Usage: [BASE=http://localhost:4317] node scripts/play-year.mjs <fixture.json> <outDir> [width] [stepPx]
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const [,, fixturePath, outDir, width = '1440', step = '700'] = process.argv
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))
// PW_HOST_RULES works around networks whose DNS can't resolve Netlify's screenshot CDN (see playwright.config.ts).
const browser = await chromium.launch({ channel: 'chrome', args: process.env.PW_HOST_RULES ? [`--host-resolver-rules=${process.env.PW_HOST_RULES}`] : [] })
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(width) < 600 ? 844 : 900 } })
await page.addInitScript(() => sessionStorage.setItem('annales.token', 'e2e-token-0123456789abcdefghij'))
await page.route('https://api.netlify.com/api/v1/**', async (route) => {
  const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
  const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) })
  if (path === '/accounts') return json(fixture.accounts)
  if (path === '/sites') return json(fixture.sites)
  const m = path.match(/^\/sites\/([^/]+)\/deploys$/)
  if (m) return json(fixture.deploys[m[1]] ?? [])
  if (/^\/[^/]+\/members$/.test(path)) return json(fixture.members)
  return route.fulfill({ status: 404, body: '{}' })
})
await page.goto((process.env.BASE ?? 'https://annales-app.netlify.app') + '/year')
await page.waitForTimeout(5000)
const H = await page.evaluate(() => document.documentElement.scrollHeight)
let y = 0, i = 0
await page.screenshot({ path: `${outDir}/w${width}-${String(i++).padStart(2,'0')}.png` })
while (y < H - 900) {
  for (let k = 0; k < Number(step); k += 100) { await page.mouse.wheel(0, 100); await page.waitForTimeout(30) }
  y += Number(step)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${outDir}/w${width}-${String(i++).padStart(2,'0')}.png` })
}
console.log('height', H, 'frames', i)
await browser.close()
