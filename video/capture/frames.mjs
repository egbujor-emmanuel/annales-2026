// Frame-stepped footage for the walkthrough: no real-time recording, so nothing can drop or stutter.
// An init script replaces the page's clock (requestAnimationFrame, performance.now, Date.now, timers). For every
// video frame we set the scroll and cursor, advance the clock by exactly 1/30 s, wait until the images on screen have
// loaded, and take a CDP screenshot. Frames are piped to ffmpeg, one file per narration line, each exactly as long as
// its line (LEAD + voice + TAIL), so nothing is ever padded with a frozen frame.
//   HEAVY_FIXTURE=<heavy.json> node frames.mjs <fixture.json> [lineId ...]
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire('C:/Users/Yoma Maroh/hackathons/netlify-unwrapped/annales/package.json')
const { chromium } = require('@playwright/test')
const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const OUT = join(ROOT, 'renders', 'frames')
const BASE = 'https://annales-app.netlify.app'
const FPS = 30
const LEAD = 0.5
const TAIL = 1.5
const SIZE = { width: 1920, height: 1080 }
const TOKEN = 'e2e-token-0123456789abcdefghij'
const [fixturePath, ...only] = process.argv.slice(2)
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))
const script = JSON.parse(readFileSync(join(ROOT, 'walkthrough.json'), 'utf8'))
mkdirSync(OUT, { recursive: true })

const voiceSeconds = (id) =>
  Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(ROOT, 'voice', `${id}.wav`)]).toString().trim())

// ---------- in-page: virtual clock, cursor overlay, finders ----------
function pageSetup() {
  if (window.__vt) return
  const realRaf = window.requestAnimationFrame.bind(window)
  const realSetTimeout = window.setTimeout.bind(window)
  const realClearTimeout = window.clearTimeout.bind(window)
  const start = performance.now()
  const dateBase = Date.now()
  let now = start
  let raf = new Map()
  let rafId = 0
  const timers = new Map()
  let timerId = 1e6
  window.requestAnimationFrame = (cb) => { rafId += 1; raf.set(rafId, cb); return rafId }
  window.cancelAnimationFrame = (id) => { raf.delete(id) }
  performance.now = () => now
  Date.now = () => dateBase + (now - start)
  // Zero-delay timeouts only yield to the event loop; they stay real so loading code isn't slowed down.
  window.setTimeout = (fn, ms, ...args) => {
    const delay = Number(ms) || 0
    if (delay <= 4) return realSetTimeout(fn, delay, ...args)
    timerId += 1
    timers.set(timerId, { at: now + delay, fn, args, every: 0 })
    return timerId
  }
  window.setInterval = (fn, ms, ...args) => {
    const every = Math.max(16, Number(ms) || 0)
    timerId += 1
    timers.set(timerId, { at: now + every, fn, args, every })
    return timerId
  }
  window.clearTimeout = window.clearInterval = (id) => { if (!timers.delete(id)) realClearTimeout(id) }
  const step = (ms) => {
    const target = now + ms
    for (let guard = 0; guard < 5000; guard += 1) {
      let next = null
      for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next[1].at)) next = [id, t]
      if (!next) break
      const [id, t] = next
      now = Math.max(now, t.at)
      if (t.every) t.at += t.every
      else timers.delete(id)
      try { if (typeof t.fn === 'function') t.fn(...t.args) } catch (e) { console.error(e) }
    }
    now = target
    const due = raf
    raf = new Map()
    for (const cb of due.values()) { try { cb(now) } catch (e) { console.error(e) } }
  }
  const visibleImages = () =>
    [...document.images].filter((img) => {
      const r = img.getBoundingClientRect()
      return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
    })
  window.__vt = {
    step,
    realRaf,
    pending: () => visibleImages().filter((img) => !img.complete).length,
  }
  // Text or element finder used by the cursor and the scroll targets. Returns a viewport point.
  window.__find = (q) => {
    const root = (q.within && document.getElementById(q.within)) || document
    let rect = null
    if (q.sel) {
      const els = [...root.querySelectorAll(q.sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
      const el = q.largest ? els.sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0] : els[0]
      if (el) rect = el.getBoundingClientRect()
    } else if (q.text || q.re) {
      const re = q.re ? new RegExp(q.re, 'i') : null
      const walker = document.createTreeWalker(root === document ? document.body : root, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const s = n.textContent
        const i = re ? s.search(re) : s.indexOf(q.text)
        if (i < 0) continue
        const len = re ? s.match(re)[0].length : q.text.length
        const range = document.createRange()
        range.setStart(n, i)
        range.setEnd(n, i + len)
        const r = range.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) { rect = r; break }
      }
    }
    if (!rect) return null
    // Elements: a point inside them (default the centre). Text: just inside its start, unless ax is given.
    const x = q.ax !== undefined ? rect.left + rect.width * q.ax : q.sel ? rect.left + rect.width / 2 : rect.left + Math.min(rect.width / 2, 60)
    const y = rect.top + rect.height * (q.ay ?? 0.62)
    return { x: x + (q.dx ?? 0), y: y + (q.dy ?? 0), top: rect.top, absTop: rect.top + scrollY }
  }
  const mount = () => {
    if (document.getElementById('demo-cursor')) return
    const c = document.createElement('div')
    c.id = 'demo-cursor'
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 3L19 12L12 13L9 20L5 3Z" fill="white" stroke="black" stroke-width="1.5" stroke-linejoin="round"/></svg>'
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:0;will-change:transform;filter:drop-shadow(1px 2px 2px rgba(0,0,0,.45))'
    const ring = document.createElement('div')
    ring.id = 'demo-ring'
    ring.style.cssText = 'position:fixed;left:0;top:0;width:60px;height:60px;border-radius:50%;border:4px solid #d23a2a;z-index:2147483646;pointer-events:none;opacity:0'
    document.documentElement.append(ring, c)
  }
  window.__ov = (s) => {
    mount()
    const c = document.getElementById('demo-cursor')
    const ring = document.getElementById('demo-ring')
    // The arrow's tip sits at (5,3) of a 24-unit box drawn at 30px, scaled 1.25.
    c.style.opacity = String(s.alpha)
    c.style.transform = `translate(${s.x - 7.8}px, ${s.y - 4.7}px) scale(1.25)`
    c.style.transformOrigin = '0 0'
    if (s.ring >= 0 && s.ring <= 1) {
      ring.style.opacity = String(1 - s.ring)
      ring.style.transform = `translate(${s.rx - 30}px, ${s.ry - 30}px) scale(${0.4 + s.ring})`
    } else ring.style.opacity = '0'
  }
}

// ---------- node side: frame loop ----------
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
const clamp01 = (p) => Math.max(0, Math.min(1, p))

function encoder(file) {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] })
  const done = new Promise((res, rej) => ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg ${code}`)))))
  return {
    write: (buf) => new Promise((res) => (ff.stdin.write(buf) ? res() : ff.stdin.once('drain', res))),
    end: () => { ff.stdin.end(); return done },
  }
}

class Shot {
  constructor(page, cdp) {
    this.page = page
    this.cdp = cdp
    this.cursor = { x: 1650, y: 900, alpha: 0 }
    this.ring = { t: -1, x: 0, y: 0 }
    this.time = 0 // seconds of captured footage in this session
  }

  async find(q) { return this.page.evaluate((qq) => window.__find(qq), q) }

  async scrollTargetY(to) {
    return this.page.evaluate(async (t) => {
      const max = document.documentElement.scrollHeight - innerHeight
      let y = scrollY
      if (t.y !== undefined) y = t.y
      else if (t.by !== undefined) y = scrollY + t.by
      else if (t.id) { const el = document.getElementById(t.id); if (el) y = scrollY + el.getBoundingClientRect().top - (t.offset ?? 60) }
      else { const p = window.__find(t); if (p) y = p.absTop - (t.offset ?? 300) }
      return Math.max(0, Math.min(max, y))
    }, to)
  }

  // Advance the page by one frame and capture it.
  async frame(scrollY) {
    const ringP = this.ring.t < 0 ? -1 : (this.time - this.ring.t) / 0.55
    const pending = await this.page.evaluate(async ({ y, ov }) => {
      if (y !== null && Math.abs(scrollY - y) > 0.3) window.scrollTo(0, y)
      window.__ov(ov)
      await new Promise((r) => window.__vt.realRaf(() => r()))
      window.__vt.step(1000 / 30)
      return window.__vt.pending()
    }, { y: scrollY, ov: { ...this.cursor, ring: ringP, rx: this.ring.x, ry: this.ring.y } })
    if (pending) {
      for (let k = 0; k < 100; k += 1) {
        await new Promise((r) => setTimeout(r, 50))
        if (!(await this.page.evaluate(() => window.__vt.pending()))) break
      }
    }
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })
    this.time += 1 / FPS
    return Buffer.from(data, 'base64')
  }

  // Run one narration line's actions for exactly `seconds`, writing frames to `file`.
  async scene(file, seconds, actions) {
    const enc = encoder(file)
    const n = Math.round(seconds * FPS)
    const live = actions.map((a) => ({ ...a, started: false, finished: false }))
    let scrollY = null
    const warned = new Set()
    for (let i = 0; i < n; i += 1) {
      const t = i / FPS
      for (const a of live) {
        if (a.finished || t < a.at) continue
        const p = a.dur ? clamp01((t - a.at) / a.dur) : 1
        if (!a.started) {
          a.started = true
          if (a.scroll) { a.from = await this.page.evaluate(() => scrollY); a.to = await this.scrollTargetY(a.scroll) }
          if (a.cursor || a.drag) a.from = { ...this.cursor }
          if (a.show !== undefined) a.fromAlpha = this.cursor.alpha
          if (a.click) {
            const pt = await this.find(a.click)
            if (pt) {
              this.cursor = { ...this.cursor, x: pt.x, y: pt.y, alpha: 1 }
              this.ring = { t: this.time, x: pt.x, y: pt.y }
              await this.page.mouse.click(pt.x, pt.y)
            } else console.warn('click target missing', JSON.stringify(a.click))
          }
          if (a.pulse) this.ring = { t: this.time, x: this.cursor.x, y: this.cursor.y }
          if (a.drag) await this.page.mouse.move(this.cursor.x, this.cursor.y).then(() => this.page.mouse.down())
        }
        if (a.scroll) scrollY = a.from + (a.to - a.from) * ease(p)
        if (a.show !== undefined) this.cursor.alpha = a.fromAlpha + (a.show - a.fromAlpha) * ease(p)
        if (a.cursor) {
          const pt = a.cursor.x !== undefined ? a.cursor : await this.find(a.cursor)
          if (pt) {
            const e = ease(p)
            this.cursor = { ...this.cursor, x: a.from.x + (pt.x - a.from.x) * e, y: a.from.y + (pt.y - a.from.y) * e, alpha: Math.max(this.cursor.alpha, a.from.alpha + (1 - a.from.alpha) * Math.min(1, p * 3)) }
            if (a.hover) await this.page.mouse.move(this.cursor.x, this.cursor.y)
          } else if (!warned.has(a)) { warned.add(a); console.warn('cursor target missing', JSON.stringify(a.cursor)) }
        }
        if (a.drag) {
          // Out to the first offset, then across to the second.
          const [d1, d2] = a.drag
          const x = p < 0.45 ? a.from.x + d1 * ease(p / 0.45) : a.from.x + d1 + (d2 - d1) * ease((p - 0.45) / 0.55)
          this.cursor = { ...this.cursor, x }
          await this.page.mouse.move(x, a.from.y)
        }
        if (p >= 1) {
          a.finished = true
          if (a.drag) await this.page.mouse.up()
        }
      }
      await enc.write(await this.frame(scrollY))
    }
    await enc.end()
  }

  // Let the page run (clock advancing, nothing captured) until `ready()` is true.
  async warm(ready, maxSeconds = 180) {
    const until = Date.now() + maxSeconds * 1000
    while (Date.now() < until) {
      for (let k = 0; k < 6; k += 1) {
        await this.page.evaluate(async () => { await new Promise((r) => window.__vt.realRaf(() => r())); window.__vt.step(1000 / 30) })
      }
      if (await ready()) return true
    }
    return false
  }

  async idle(seconds) {
    for (let k = 0; k < seconds * FPS; k += 1) {
      await this.page.evaluate(async () => { await new Promise((r) => window.__vt.realRaf(() => r())); window.__vt.step(1000 / 30) })
    }
  }
}

const routeFixture = (page, data) =>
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

const bodyHas = (shot, re) => () => shot.page.evaluate((s) => new RegExp(s).test(document.body.innerText), re)

async function open(setup) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP d33wubrfki0l68.cloudfront.net 143.204.51.109'] })
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1 })
  await context.addInitScript(pageSetup)
  const page = await context.newPage()
  page.on('pageerror', (e) => console.warn('page error:', e.message))
  const cdp = await context.newCDPSession(page)
  const shot = new Shot(page, cdp)
  await setup(shot)
  return { shot, close: () => browser.close() }
}

// ---------- sessions: page setup, then one scene per narration line ----------
const SESSIONS = [
  {
    lines: ['intro', 'step1'],
    async setup(s) {
      await s.page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
      await s.warm(async () => (await s.find({ sel: '.ycar-count' })) !== null && !(await s.page.evaluate(() => window.__vt.pending())))
      await s.idle(3)
    },
  },
  {
    lines: ['step2', 'step3', 'step4', 'step5', 'step6', 'step7'],
    async setup(s) {
      await s.page.addInitScript((t) => sessionStorage.setItem('annales.token', t), TOKEN)
      await routeFixture(s.page, fixture)
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await s.page.goto(BASE + '/year', { waitUntil: 'domcontentloaded' })
        await s.warm(bodyHas(s, 'changed its look|kept its look'), 240)
        if (await bodyHas(s, 'changed its look')()) break
        console.log('redesign not found, reloading', attempt)
      }
      await s.page.evaluate(() => window.scrollTo(0, 0))
      await s.idle(2.5)
    },
  },
  {
    lines: ['heavy'],
    async setup(s) {
      const heavy = JSON.parse(readFileSync(process.env.HEAVY_FIXTURE, 'utf8'))
      await s.page.addInitScript((t) => sessionStorage.setItem('annales.token', t), TOKEN)
      await routeFixture(s.page, heavy)
      await s.page.goto(BASE + '/year', { waitUntil: 'domcontentloaded' })
      await s.warm(async () => (await bodyHas(s, 'titled deploys')()) && !(await bodyHas(s, 'Sorting')()), 300)
      const y = await s.scrollTargetY({ id: 'shipped', offset: 60 })
      await s.page.evaluate((yy) => window.scrollTo(0, yy), y)
      await s.idle(1.5)
    },
  },
  {
    lines: ['database'],
    async setup(s) {
      await s.page.goto(BASE + '/r/UdiTWXujBJ', { waitUntil: 'domcontentloaded', timeout: 90000 })
      await s.warm(async () => (await bodyHas(s, 'Kept in Netlify Database')()) && (await s.page.evaluate(() => [...document.images].some((i) => i.complete && i.naturalWidth > 400))))
      await s.idle(1.5)
    },
  },
  {
    lines: ['honest'],
    async setup(s) {
      await s.page.goto(BASE + '/how', { waitUntil: 'domcontentloaded' })
      await s.warm(bodyHas(s, 'Netlify deletes old deploys'))
      await s.idle(1)
    },
  },
  {
    lines: ['judges'],
    async setup(s) {
      await s.page.goto(BASE + '/judges', { waitUntil: 'domcontentloaded' })
      await s.warm(bodyHas(s, 'five minutes|Five minutes|0:00'))
      await s.idle(1)
    },
  },
  {
    lines: ['close'],
    async setup(s) {
      await s.page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
      await s.warm(async () => (await s.find({ sel: '.ycar-count' })) !== null && !(await s.page.evaluate(() => window.__vt.pending())))
      await s.idle(6)
    },
  },
]

// Actions per line. `v(f)` is the moment a fraction f of the way through the voice; times are seconds into the scene.
const SCENES = {
  intro: (v) => [
    { at: 0.6, dur: 0.6, show: 1 },
    { at: 0.6, dur: 1.4, cursor: { sel: '.ycar-cap', ax: 0.75, ay: 0.2, dy: -160 } },
    { at: v(0.5), dur: 1.2, cursor: { sel: '.ycar-cap-text', ax: 0.35, ay: 0.5 } },
  ],
  step1: (v) => [
    { at: v(0.12), dur: 1.0, cursor: { sel: '.ycar-count', ax: 0.5, ay: 0.7, dy: 4 } },
    { at: v(0.38), dur: 0.7, cursor: { sel: 'button[aria-label="Next deploy"]', ax: 0.5, ay: 0.6 } },
    { at: v(0.38) + 0.85, click: { sel: 'button[aria-label="Next deploy"]', ax: 0.5, ay: 0.6 } },
    { at: v(0.62), dur: 1.3, hover: true, cursor: { re: 'Sign in with Netlify', ax: 0.5, ay: 0.6 } },
    { at: v(0.84), pulse: true },
  ],
  step2: (v, d) => [
    { at: 0.5, dur: 0.6, show: 1 },
    { at: 0.5, dur: 1.2, cursor: { text: 'You deployed', dy: 6 } },
    { at: v(0.5), dur: 0.9, cursor: { x: 1680, y: 860 } },
    { at: v(0.5), dur: d - v(0.5) - 0.1, scroll: { id: 'first-frame', offset: 700 } },
  ],
  step3: (v) => [
    { at: 0, dur: 1.5, scroll: { id: 'reel', offset: 60 } },
    { at: 1.4, dur: 0.8, cursor: { re: 'went through', dy: 4 } },
    { at: v(0.55), dur: 1.5, scroll: { id: 'days', offset: 60 } },
    { at: v(0.55) + 1.4, dur: 0.7, cursor: { re: 'busiest', within: 'days', dy: 4 } },
  ],
  step4: (v) => [
    { at: 0, dur: 1.5, scroll: { id: 'redesigns', offset: 60 } },
    { at: 1.4, dur: 0.9, cursor: { text: 'pixel by pixel', within: 'redesigns', dy: 4 } },
    { at: v(0.28), dur: 0.9, hover: true, cursor: { sel: '[role="slider"]', within: 'redesigns', ax: 0.5, ay: 0.5 } },
    { at: v(0.28) + 1.0, dur: 2.8, drag: [-260, 220] },
    { at: v(0.58), dur: 1.1, cursor: { text: 'It went from', within: 'redesigns', dy: 4 } },
    { at: v(0.8), dur: 0.7, cursor: { text: 'Read by AI', within: 'redesigns', dy: 4 } },
  ],
  step5: (v) => [
    { at: 0, dur: 1.5, scroll: { id: 'shipped', offset: 60 } },
    { at: 1.3, dur: 0.7, cursor: { re: '^Fixes$', within: 'shipped', dx: 30 } },
    { at: 2.1, dur: 1.0, cursor: { re: '^Content$', within: 'shipped', dx: 30 } },
    { at: v(0.62), dur: 1.4, scroll: { id: 'hard-ones', offset: 60 } },
    { at: v(0.62) + 1.3, dur: 0.7, cursor: { re: 'build failed|builds? failed|failed builds', within: 'hard-ones', dy: 4 } },
  ],
  step6: (v) => [
    { at: 0, dur: 1.5, scroll: { id: 'among-everyone', offset: 60 } },
    { at: 1.4, dur: 0.9, cursor: { text: 'For scale', dy: 4 } },
    { at: v(0.42), dur: 0.9, hover: true, cursor: { re: 'Add my counts and compare', ax: 0.5, ay: 0.6 } },
    { at: v(0.42) + 1.0, click: { re: 'Add my counts and compare', ax: 0.5, ay: 0.6 } },
    { at: v(0.42) + 2.4, dur: 0.9, cursor: { sel: 'li span.text-cinis', within: 'among-everyone', ax: 0.2, ay: 0.6 } },
  ],
  step7: (v) => [
    { at: 0, dur: 1.6, scroll: { id: 'ending', offset: 60 } },
    { at: 1.6, dur: 0.9, cursor: { re: '^First', within: 'ending', dy: 4 } },
    { at: v(0.5), dur: 0.9, cursor: { re: '^Latest', within: 'ending', dy: 4 } },
    { at: v(0.76), dur: 0.8, cursor: { re: 'It went from|Across the whole year', within: 'ending', dy: 4 } },
  ],
  heavy: (v) => [
    { at: 0.5, dur: 0.6, show: 1 },
    { at: 0.5, dur: 1.0, cursor: { re: '^Housekeeping$', within: 'shipped', dx: 30 } },
    { at: 2.0, dur: 1.2, cursor: { re: '^Features$', within: 'shipped', dx: 30 } },
    { at: v(0.5), dur: 1.5, scroll: { id: 'hard-ones', offset: 60 } },
    { at: v(0.5) + 1.5, dur: 0.8, cursor: { text: 'times in a row', within: 'hard-ones', dy: 4 } },
  ],
  database: (v) => [
    { at: 0.5, dur: 0.6, show: 1 },
    { at: 0.5, dur: 1.2, cursor: { sel: 'img', largest: true, ax: 0.55, ay: 0.45 } },
    { at: v(0.3), dur: 1.2, cursor: { text: 'Kept in Netlify Database', dy: 4 } },
    { at: v(0.62), dur: 3.0, scroll: { by: 260 } },
    { at: v(0.62), dur: 3.0, cursor: { text: 'Kept in Netlify Database', dy: 4 } },
  ],
  honest: (v) => [
    { at: 0.2, dur: 2.0, scroll: { text: 'Netlify deletes old deploys', offset: 360 } },
    { at: 0.8, dur: 0.6, show: 1 },
    { at: 2.2, dur: 0.9, cursor: { text: 'Netlify deletes old deploys', dy: 4 } },
    { at: v(0.55), dur: 2.0, cursor: { text: 'says where that starts', dy: 4 } },
  ],
  judges: (v) => [
    { at: 0.5, dur: 0.6, show: 1 },
    { at: 0.5, dur: 1.0, cursor: { text: '0:00', dy: 4 } },
    { at: v(0.42), dur: 2.0, scroll: { re: 'no 2026 deploys|No deploys this year', offset: 520 } },
    { at: v(0.42), dur: 2.1, cursor: { re: 'no 2026 deploys|No deploys this year', dy: 4 } },
  ],
  close: () => [],
}

const lines = new Map(script.lines.map((l) => [l.id, l]))
for (const session of SESSIONS) {
  const ids = session.lines.filter((id) => !only.length || only.includes(id))
  if (!ids.length) continue
  console.log('session', session.lines.join(','))
  const { shot, close } = await open(session.setup)
  for (const id of session.lines) {
    const voice = voiceSeconds(id)
    const seconds = LEAD + voice + TAIL
    const v = (f) => LEAD + f * voice
    const file = join(OUT, `${id}.mp4`)
    if (!lines.has(id)) throw new Error(`no line ${id}`)
    const t0 = Date.now()
    if (ids.includes(id)) await shot.scene(file, seconds, SCENES[id](v, seconds))
    else await shot.scene(join(OUT, `_skip_${id}.mp4`), seconds, SCENES[id](v, seconds))
    console.log(id, seconds.toFixed(1), 's in', ((Date.now() - t0) / 1000).toFixed(0), 's')
  }
  await close()
}
console.log('done')
