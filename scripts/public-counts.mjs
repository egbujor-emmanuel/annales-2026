// Production deploy counts for the public reference sites, as Netlify's public record holds them.
// Netlify deletes deploys after each site's retention period, so a site's 2026 record starts on its oldest kept
// deploy ("since"), not on 1 January. Counts are kept per UTC day so the film can compare like with like.
//
//   node scripts/public-counts.mjs            refresh since/days/productionDeploys in public/data/public-year.json
//
// Imported by bake-public-year.mjs for the same fields.
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const API = 'https://api.netlify.com/api/v1'
const PAGE_SIZE = 100
const MAX_PAGES = 40
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Every kept, ready production deploy of `site` created in `year`, newest first. */
export async function yearDeploys(site, year) {
  const out = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await fetch(`${API}/sites/${site}/deploys?per_page=${PAGE_SIZE}&production=true&page=${page}`)
    if (!r.ok) throw new Error(`${site}: HTTP ${r.status}`)
    const batch = await r.json()
    if (!Array.isArray(batch) || batch.length === 0) break
    out.push(...batch)
    if (batch.at(-1).created_at < `${year}-01-01`) break
    await sleep(250)
  }
  return out.filter((d) => d.state === 'ready' && d.created_at.startsWith(String(year)))
}

/** since: the first day the record holds; days: production deploys per UTC day. */
export function countsFrom(deploys) {
  const days = {}
  for (const d of deploys) {
    const day = d.created_at.slice(0, 10)
    days[day] = (days[day] ?? 0) + 1
  }
  const sorted = Object.keys(days).sort()
  return { since: sorted[0] ?? null, days: Object.fromEntries(sorted.map((k) => [k, days[k]])), productionDeploys: deploys.length }
}

async function refresh() {
  const path = 'public/data/public-year.json'
  const data = JSON.parse(await readFile(path, 'utf8'))
  const frames = []
  for (const f of data.frames) {
    const c = countsFrom(await yearDeploys(f.site, data.year))
    frames.push({ ...f, ...c })
    console.log(`${f.site}: ${c.productionDeploys} production deploys kept since ${c.since}`)
  }
  await writeFile(path, JSON.stringify({ ...data, readAt: new Date().toISOString(), frames }, null, 2) + '\n')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await refresh()
