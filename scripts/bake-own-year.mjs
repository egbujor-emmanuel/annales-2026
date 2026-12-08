// Writes public/data/own-year.json: Annales's own deploy history this year, read from Netlify through the CLI login.
// Only public facts about our own site are kept (dates, states, titles, screenshot and permalink URLs).
import { mkdirSync, writeFileSync } from 'node:fs'
import { api } from './netlify-token.mjs'

const SITE_ID = 'b6489fe5-4469-4fc1-af4e-4ee96da6e8ea' // tabula-k7r2 (Annales)
const year = new Date().getUTCFullYear()
const since = Date.UTC(year, 0, 1)

const site = api('getSite', { site_id: SITE_ID })
const deploys = []
for (let page = 1; page < 50; page += 1) {
  const batch = api('listSiteDeploys', { site_id: SITE_ID, per_page: 100, page })
  deploys.push(...batch)
  if (batch.length < 100 || batch.some((d) => Date.parse(d.created_at) < since)) break
}

const keep = deploys
  .filter((d) => Date.parse(d.created_at) >= since && (d.state === 'ready' || d.state === 'error'))
  .map((d) => ({
    id: d.id,
    site_id: d.site_id,
    state: d.state,
    context: d.context,
    created_at: d.created_at,
    published_at: d.published_at ?? null,
    title: d.title ?? null,
    commit_message: d.commit_message ?? null,
    error_message: d.error_message ?? null,
    screenshot_url: d.screenshot_url ?? null,
    branch: d.branch ?? null,
    commit_ref: d.commit_ref ?? null,
    framework: d.framework ?? null,
    deploy_ssl_url: d.deploy_ssl_url ?? null,
    deploy_time: d.deploy_time ?? null,
    deploy_source: d.deploy_source ?? null,
    links: { permalink: d.links?.permalink ?? null },
  }))

mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/own-year.json', JSON.stringify({ siteName: site.name, year, readAt: new Date().toISOString(), deploys: keep }, null, 0))
console.log(`own-year.json: ${keep.length} deploys, ${keep.filter((d) => d.screenshot_url).length} with screenshots`)
