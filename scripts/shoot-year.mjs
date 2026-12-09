// Screenshot of /year signed in, replaying recorded Netlify responses.
// Usage: node scripts/shoot-year.mjs <fixture.json> <out.png> [base] [width]
// Full page with reduced motion by default; MOTION=1 SCROLL=<px> takes one viewport mid-animation instead.
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const [,, fixturePath, out, base = 'http://localhost:4317', width = '1440'] = process.argv
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 } })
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
const motion = process.env.MOTION === '1'
await page.emulateMedia({ reducedMotion: motion ? 'no-preference' : 'reduce' })
await page.goto(base + '/year')
await page.waitForTimeout(6000)
if (motion) {
  // Step the wheel so Lenis and ScrollTrigger see a real scroll, then let the frame settle.
  const target = Number(process.env.SCROLL ?? 0)
  for (let y = 0; y < target; y += 200) { await page.mouse.wheel(0, 200); await page.waitForTimeout(40) }
  await page.waitForTimeout(1500)
}
await page.screenshot({ path: out, fullPage: !motion })
console.log('height', await page.evaluate(() => document.documentElement.scrollHeight))
await browser.close()
