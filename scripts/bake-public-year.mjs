// Bakes the home reel: one real production deploy per month of the year, from public Netlify
// sites whose deploy history Netlify serves without a token. Each frame is the deploy opened at
// its permanent address and photographed, so the image is that deploy as it was.
//
//   node scripts/bake-public-year.mjs
//
// Writes public/data/public-year.json and public/reel/<site>.webp.
import { mkdir, writeFile } from 'node:fs/promises'

const headline = (title) => {
  const first = (title ?? '').split('\n')[0].trim()
  return first || null
}
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const YEAR = 2026
const API = 'https://api.netlify.com/api/v1'
// Month (1-12) -> public site, in date order. Netlify's public history for most sites starts in
// spring, so each month was checked to hold real deploys for its site. Chosen for visual range.
const LINEUP = [
  [4, 'kubernetes.io'],
  [4, 'prometheus.io'],
  [5, 'gohugo.io'],
  [5, 'fluxcd.io'],
  [6, 'eslint.org'],
  [6, 'babeljs.io'],
  [7, 'vuejs.org'],
  [7, 'vite.dev'],
  [8, 'cert-manager.io'],
  [9, 'prettier.io'],
  [10, 'nuxt.com'],
  [10, 'docusaurus.io'],
  [10, 'redux.js.org'],
  [10, 'pinia.vuejs.org'],
  [11, 'opentelemetry.io'],
  [12, 'helm.sh'],
]
const MAX_FRAMES = 12
const PAGE_SIZE = 100
const MAX_PAGES = 30
const VIEWPORT = { width: 1440, height: 900 }
const SETTLE_MS = 2500
const FRAME = { width: 960, height: 600 }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function yearDeploys(site) {
  const out = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await fetch(`${API}/sites/${site}/deploys?per_page=${PAGE_SIZE}&production=true&page=${page}`)
    if (!r.ok) throw new Error(`${site}: HTTP ${r.status}`)
    const batch = await r.json()
    if (!Array.isArray(batch) || batch.length === 0) break
    out.push(...batch)
    if (batch.at(-1).created_at < `${YEAR}-01-01`) break
    await sleep(250)
  }
  return out.filter((d) => d.state === 'ready' && d.created_at.startsWith(String(YEAR)))
}

function pickForMonth(deploys, month) {
  const key = `${YEAR}-${String(month).padStart(2, '0')}`
  const inMonth = deploys.filter((d) => d.created_at.startsWith(key))
  // Prefer deploys that carry a commit title, so the frame can say what shipped.
  const titled = inMonth.filter((d) => d.title && d.title.trim())
  const pool = titled.length > 0 ? titled : inMonth
  if (pool.length > 0) return pool[Math.floor(pool.length / 2)]
  // Nothing that month: the nearest earlier deploy this year.
  return deploys.find((d) => d.created_at < key) ?? null
}

const bareHost = (u) => new URL(u).hostname.replace(/^www\./, '')

/** Photographs the deploy. Returns false when its permanent address no longer serves the site. */
async function capture(browser, url, file) {
  const page = await browser.newPage({ viewport: VIEWPORT, reducedMotion: 'reduce' })
  try {
    const res = await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => null)
    if (!res || res.status() >= 400) return false
    await sleep(SETTLE_MS)
    if (/not found/i.test(await page.title())) return false
    const png = await page.screenshot({ type: 'png' })
    await sharp(png).resize(FRAME.width, FRAME.height).webp({ quality: 74 }).toFile(file)
    return true
  } finally {
    await page.close()
  }
}

await mkdir('public/reel', { recursive: true })
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' })
const frames = []
try {
  for (const [month, site] of LINEUP) {
    if (frames.length >= MAX_FRAMES) break
    const deploys = await yearDeploys(site)
    const pick = pickForMonth(deploys, month)
    if (pick && bareHost(pick.url) !== bareHost(`https://${site}`)) {
      console.error(`skip ${site}: Netlify resolves it to ${pick.url}`)
      continue
    }
    if (!pick) {
      console.error(`skip ${site}: no ${YEAR} production deploy in or before month ${month}`)
      continue
    }
    // The deploy's own immutable address. deploy_ssl_url is sometimes a branch alias instead.
    const permalink = `https://${pick.id}--${pick.name}.netlify.app`
    const slug = site.replace(/[^a-z0-9]+/gi, '-')
    const image = `/reel/${slug}.webp`
    if (!(await capture(browser, permalink, `public${image}`))) {
      console.error(`skip ${site}: its ${pick.created_at} deploy no longer serves at ${permalink}`)
      continue
    }
    frames.push({
      site,
      month,
      deployId: pick.id,
      createdAt: pick.created_at,
      // First line only: commit bodies can carry Co-authored-by trailers with people's email addresses.
      title: headline(pick.title),
      branch: pick.branch ?? null,
      commitUrl: pick.commit_url ?? null,
      permalink,
      productionDeploys: deploys.length,
      image,
    })
    console.log(`${site}: ${deploys.length} production deploys in ${YEAR}; frame ${pick.created_at}`)
  }
} finally {
  await browser.close()
}

if (frames.length === 0) {
  console.error('no frames captured; leaving the existing public-year.json alone')
  process.exit(1)
}
const data = { year: YEAR, readAt: new Date().toISOString(), source: `${API}/sites/{site}/deploys?production=true`, frames }
await writeFile('public/data/public-year.json', JSON.stringify(data, null, 2) + '\n')
console.log(`wrote ${frames.length} frames`)
