// Real footage of the live site for the demo film: 1920x1080, a visible cursor, a ring on every click, and a log of
// every click and named moment (ms from clip start) so sounds and cuts land on the right frame.
// The signed-in film is replayed from a recording of our own team's real Netlify API responses (scripts/record-fixtures.mjs).
//   node record.mjs <fixture.json> [segment ...]      segments: home film record how (default: all)
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire('C:/Users/Yoma Maroh/hackathons/netlify-unwrapped/annales/package.json')
const { chromium } = require('@playwright/test')
const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = join(HERE, 'clips')
const BASE = 'https://annales-app.netlify.app'
const SIZE = { width: 1920, height: 1080 }
const [fixturePath, ...wanted] = process.argv.slice(2)
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))
mkdirSync(OUT, { recursive: true })

const overlay = () => {
  if (document.getElementById('demo-cursor')) return
  const c = document.createElement('div')
  c.id = 'demo-cursor'
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 3L19 12L12 13L9 20L5 3Z" fill="white" stroke="black" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  c.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:960px;top:700px;transform:scale(1.25);transform-origin:0 0;filter:drop-shadow(1px 2px 2px rgba(0,0,0,.4))'
  document.documentElement.appendChild(c)
  document.addEventListener('mousemove', (e) => { c.style.left = `${e.clientX}px`; c.style.top = `${e.clientY}px` }, true)
  window.__ring = (x, y) => {
    const r = document.createElement('div')
    r.style.cssText = `position:fixed;z-index:2147483646;pointer-events:none;left:${x - 30}px;top:${y - 30}px;width:60px;height:60px;border-radius:50%;border:4px solid #d23a2a;transform:scale(.4);opacity:1;transition:transform .45s ease-out,opacity .45s ease-out`
    document.documentElement.appendChild(r)
    requestAnimationFrame(() => { r.style.transform = 'scale(1.4)'; r.style.opacity = '0' })
    setTimeout(() => r.remove(), 600)
  }
}

async function session(name, run) {
  const browser = await chromium.launch({ channel: 'chrome', args: [`--host-resolver-rules=MAP d33wubrfki0l68.cloudfront.net 143.204.51.109`] })
  const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT, size: SIZE } })
  const page = await context.newPage()
  const t0 = Date.now()
  const log = []
  const mark = (label, kind = 'mark') => log.push({ label, kind, atMs: Date.now() - t0 })
  const ensure = () => page.evaluate(overlay).catch(() => {})
  page.on('load', ensure)
  const glide = async (x, y, steps = 18) => { await ensure(); await page.mouse.move(x, y, { steps }); await page.waitForTimeout(200) }
  const click = async (locator, label) => {
    const el = page.locator(locator).first()
    await el.scrollIntoViewIfNeeded()
    const b = await el.boundingBox()
    await glide(b.x + b.width / 2, b.y + b.height / 2)
    await page.evaluate(([x, y]) => window.__ring?.(x, y), [b.x + b.width / 2, b.y + b.height / 2])
    mark(label, 'click')
    await el.click()
  }
  const wheel = async (px, perStep = 60, pause = 28) => { for (let k = 0; k < px; k += perStep) { await page.mouse.wheel(0, perStep); await page.waitForTimeout(pause) } }
  const wheelTo = async (id, offset = 60) => {
    for (let k = 0; k < 600; k++) {
      const top = await page.evaluate((i) => document.getElementById(i)?.getBoundingClientRect().top ?? 0, id)
      if (top <= offset) break
      await page.mouse.wheel(0, Math.min(50, top - offset + 5))
      await page.waitForTimeout(28)
    }
  }
  await run({ page, mark, glide, click, wheel, wheelTo, ensure })
  mark('end')
  const video = page.video()
  await context.close()
  await browser.close()
  renameSync(await video.path(), join(OUT, `${name}.webm`))
  writeFileSync(join(OUT, `${name}.log.json`), JSON.stringify(log, null, 1))
  console.log(name, 'recorded', log.length, 'events')
}

const routeFixture = (page, data = fixture) =>
  page.route('https://api.netlify.com/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) })
    if (path === '/accounts') return json(data.accounts)
    if (path === '/sites') return json(data.sites)
    const m = path.match(/^\/sites\/([^/]+)\/deploys$/)
    if (m) return json(data.deploys[m[1]] ?? [])
    if (/^\/[^/]+\/members$/.test(path)) return json(data.members)
    return route.fulfill({ status: 404, body: '{}' })
  })

const SEGMENTS = {
  async home({ page, mark, glide, click, ensure }) {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await ensure()
    await page.waitForTimeout(3000)
    mark('reel playing')
    await page.waitForTimeout(7000)
    await click('button[aria-label="Next deploy"]', 'next frame')
    await page.waitForTimeout(3000)
    await click('button[aria-label="Next deploy"]', 'next frame')
    await page.waitForTimeout(3000)
    const sign = page.getByRole('link', { name: /Sign in with Netlify/ }).or(page.getByRole('button', { name: /Sign in with Netlify/ })).first()
    const b = await sign.boundingBox()
    await glide(b.x + b.width / 2, b.y + b.height / 2, 30)
    mark('hover sign in')
    await page.waitForTimeout(2500)
  },
  async film({ page, mark, wheel, wheelTo, glide, ensure }) {
    await page.addInitScript(() => sessionStorage.setItem('annales.token', 'e2e-token-0123456789abcdefghij'))
    await routeFixture(page)
    await page.goto(BASE + '/year')
    await ensure()
    mark('year loading')
    for (let t = 0, last = 0, stable = 0; t < 60 && stable < 3; t++) {
      await page.waitForTimeout(1000)
      const h = await page.evaluate(() => document.documentElement.scrollHeight)
      stable = h === last && h > 2000 ? stable + 1 : 0
      last = h
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const verdict = await page.waitForFunction(() => /changed its look|kept its look/.test(document.body.innerText), null, { timeout: 90000 }).then(() => page.evaluate(() => document.body.innerText)).catch(() => '')
      if (/changed its look/.test(verdict)) break
      console.log('redesign not found, reloading', attempt)
      await page.reload()
      await page.waitForTimeout(8000)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(1500)
    mark('opening')
    await page.waitForTimeout(2500)
    await wheel(1800, 40, 30) // the tunnel
    mark('tunnel done')
    await wheelTo('reel')
    mark('reel')
    await wheel(900, 40, 35)
    await wheelTo('days')
    mark('calendar')
    await page.waitForTimeout(2500)
    await wheelTo('redesigns')
    mark('redesigns')
    await page.getByText('Read by AI').first().waitFor({ timeout: 40000 }).catch(() => {})
    await page.waitForTimeout(1500)
    const handle = page.locator('[role="slider"]').first()
    const hb = await handle.boundingBox().catch(() => null)
    if (hb) {
      const x = hb.x + hb.width / 2
      const y = hb.y + hb.height / 2
      await glide(x, y)
      await page.evaluate(([a, b]) => window.__ring?.(a, b), [x, y])
      mark('drag start', 'click')
      await page.mouse.down()
      await page.mouse.move(x - 260, y, { steps: 30 })
      await page.mouse.move(x + 220, y, { steps: 40 })
      await page.mouse.up()
      mark('drag end')
    }
    await page.waitForTimeout(2500)
    mark('ai line')
    await glide(1300, 330)
    await page.waitForTimeout(2500)
    await wheelTo('shipped')
    mark('shipped')
    await page.waitForTimeout(3500)
    await wheelTo('hard-ones')
    mark('hard ones')
    await page.waitForTimeout(3000)
    await wheelTo('team')
    await wheelTo('among-everyone')
    mark('among everyone')
    await page.waitForTimeout(3000)
    await wheelTo('ending')
    mark('ending')
    await page.waitForTimeout(4500)
    await wheelTo('record')
    mark('record')
    await page.waitForTimeout(3000)
  },
  async judges({ page, mark, wheel, ensure }) {
    await page.goto(BASE + '/judges', { waitUntil: 'load' })
    await ensure()
    await page.waitForTimeout(2500)
    mark('judges page')
    await page.waitForTimeout(4000)
    await wheel(700, 30, 45)
    await page.waitForTimeout(3000)
  },
  async heavy({ page, mark, wheel, wheelTo, ensure }) {
    const heavy = JSON.parse(readFileSync(process.env.HEAVY_FIXTURE, 'utf8'))
    await page.addInitScript(() => sessionStorage.setItem('annales.token', 'e2e-token-0123456789abcdefghij'))
    await routeFixture(page, heavy)
    await page.goto(BASE + '/year')
    await ensure()
    await page.waitForFunction(() => /titled deploys/.test(document.body.innerText) && !/Sorting/.test(document.body.innerText), null, { timeout: 120000 }).catch(() => {})
    await page.waitForTimeout(3000)
    mark('opening')
    await page.waitForTimeout(3000)
    await wheel(1800, 60, 25)
    await wheelTo('shipped')
    mark('shipped')
    await page.waitForTimeout(4000)
    await wheelTo('hard-ones')
    mark('hard ones')
    await page.waitForTimeout(4000)
  },
  async record({ page, mark, wheel, ensure }) {
    await page.goto(BASE + '/r/UdiTWXujBJ', { waitUntil: 'domcontentloaded', timeout: 90000 })
    await ensure()
    await page.getByText('Kept in Netlify Database').first().waitFor({ timeout: 60000 }).catch(() => {})
    await page.waitForFunction(() => [...document.images].some((i) => i.complete && i.naturalWidth > 400), null, { timeout: 60000 }).catch(() => console.log('frame not loaded'))
    await page.waitForTimeout(2000)
    mark('record page')
    await page.waitForTimeout(5000)
    await wheel(500, 40, 40)
    await page.waitForTimeout(2500)
  },
  async how({ page, mark, wheelTo, wheel, ensure }) {
    await page.goto(BASE + '/how', { waitUntil: 'load' })
    await ensure()
    await page.waitForTimeout(1500)
    await wheelTo('privacy', 80)
    mark('retention')
    await page.waitForTimeout(5000)
    await wheel(400, 40, 40)
    await page.waitForTimeout(2000)
  },
}

for (const name of wanted.length ? wanted : Object.keys(SEGMENTS)) await session(name, SEGMENTS[name])
