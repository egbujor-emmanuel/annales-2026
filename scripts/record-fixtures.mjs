// Records real Netlify API responses from our own account for Playwright, with personal fields stripped.
import { writeFileSync } from 'node:fs'
import { api } from './netlify-token.mjs'

const strip = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))
const accounts = api('listAccountsForUser').map((a) => ({ id: a.id, name: 'Annales test team', slug: a.slug, type_name: a.type_name }))
const sites = api('listSites', { filter: 'all' }).map((s) => ({
  id: s.id, name: s.name, url: s.url, ssl_url: s.ssl_url, screenshot_url: s.screenshot_url, updated_at: s.updated_at, created_at: s.created_at,
  account_slug: s.account_slug, account_name: 'Annales test team',
}))
const deploys = {}
for (const s of sites) deploys[s.id] = api('listSiteDeploys', { site_id: s.id, per_page: 100 }).map((d) => strip(d, ['committer_email', 'user_email']))
const members = api('listMembersForAccount', { account_slug: accounts[0].slug }).map((m) => ({ id: m.id, user_id: m.user_id, full_name: 'Test Owner', role: m.role }))
writeFileSync('tests/e2e/fixtures/netlify.json', JSON.stringify({ recordedAt: new Date().toISOString(), accounts, sites, deploys, members }, null, 1))
console.log('recorded', sites.length, 'sites', Object.values(deploys).flat().length, 'deploys')
