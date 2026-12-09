// Lists elements wider than the viewport on /year (signed in, recorded responses). Usage: node scripts/find-overflow.mjs <fixture.json> [width]
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const [,, fixturePath, width = '390'] = process.argv
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: Number(width), height: 844 } })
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
await page.goto('http://localhost:4317/year')
await page.waitForTimeout(5000)
console.log(await page.evaluate(() => {
  const vw = document.documentElement.clientWidth
  const out = [`scrollWidth ${document.documentElement.scrollWidth} vs ${vw}`]
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect()
    if (r.right > vw + 1 && r.width > 0) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} right=${Math.round(r.right)} w=${Math.round(r.width)}`)
  }
  return out.slice(0, 15).join('\n')
}))
await browser.close()
