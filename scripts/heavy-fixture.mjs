// Builds a heavy test account: a recorded account plus four public open-source sites' real 2026 deploys
// Anonymous site objects carry no updated_at, which the loader uses to pick active sites, so the newest deploy stands in.
// (anonymous public API, capped at 1,200 each). Usage: node scripts/heavy-fixture.mjs <recorded.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs'
const [,, realPath, out] = process.argv
const real = JSON.parse(readFileSync(realPath, 'utf8'))
const since = Date.UTC(2026, 0, 1)
const KEEP = ['id','site_id','state','context','created_at','published_at','title','error_message','branch','commit_ref','deploy_ssl_url','deploy_time']
for (const domain of ['gohugo.io', 'eslint.org', 'vite.dev', 'prettier.io']) {
  const site = await (await fetch(`https://api.netlify.com/api/v1/sites/${domain}`)).json()
  const deploys = []
  for (let page = 1; page <= 12; page++) {
    const batch = await (await fetch(`https://api.netlify.com/api/v1/sites/${domain}/deploys?per_page=100&page=${page}`)).json()
    deploys.push(...batch)
    if (batch.length < 100 || batch.some(d => Date.parse(d.created_at) < since)) break
  }
  const kept = deploys.map(d => ({ ...Object.fromEntries(KEEP.filter(k => k in d).map(k => [k, d[k]])), links: { permalink: null } }))
  real.sites.push({ id: site.id, name: site.name, url: site.url, ssl_url: site.ssl_url, screenshot_url: null, updated_at: site.updated_at ?? kept[0]?.created_at, created_at: site.created_at ?? kept.at(-1)?.created_at, account_slug: real.accounts[0].slug, account_name: real.accounts[0].name })
  real.deploys[site.id] = kept
  const y = kept.filter(d => Date.parse(d.created_at) >= since)
  console.log(domain, site.name, y.length, 'in 2026', y.filter(d => d.state === 'error').length, 'errors', y[y.length-1]?.created_at)
}
writeFileSync(out, JSON.stringify(real))
