import { describe, expect, it } from 'vitest'
import { activeSites, loadYear, rankSiteYears } from './loader'
import type { Deploy, Site } from './types'

const site = (id: string, updated_at: string): Site => ({
  id, name: id, url: null, ssl_url: null, screenshot_url: null, updated_at, created_at: '2025-01-01T00:00:00Z', account_slug: null, account_name: null,
})
const deploy = (id: string, site_id: string, created_at: string): Partial<Deploy> => ({ id, site_id, created_at, state: 'ready', context: 'production' })

function fakeApi(routes: Record<string, unknown | number>): (url: string) => Promise<Response> {
  return async (url) => {
    const path = new URL(url).pathname
    const hit = routes[path]
    if (typeof hit === 'number') return new Response('{}', { status: hit })
    if (hit === undefined) return new Response('[]', { status: 404 })
    return new Response(JSON.stringify(hit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
}

describe('loader', () => {
  it('reads only sites touched this year, most recent first', () => {
    const out = activeSites([site('old', '2025-12-31T23:00:00Z'), site('a', '2026-03-01T00:00:00Z'), site('b', '2026-05-01T00:00:00Z')], 2026)
    expect(out.map((s) => s.id)).toEqual(['b', 'a'])
  })

  it('ranks sites by deploys and drops empty ones', () => {
    const s1 = { site: site('s1', '2026-01-02T00:00:00Z'), deploys: [deploy('1', 's1', '2026-01-02T00:00:00Z')] as Deploy[] }
    const s2 = { site: site('s2', '2026-01-03T00:00:00Z'), deploys: [deploy('2', 's2', '2026-01-02T00:00:00Z'), deploy('3', 's2', '2026-01-03T00:00:00Z')] as Deploy[] }
    const s3 = { site: site('s3', '2026-01-04T00:00:00Z'), deploys: [] }
    expect(rankSiteYears([s1, s2, s3]).map((s) => s.site.id)).toEqual(['s2', 's1'])
  })

  it('streams progress, keeps only this year, and skips sites Netlify hides', async () => {
    const progress: string[] = []
    const fetcher = fakeApi({
      '/api/v1/accounts': [{ id: 'acc', name: 'A', slug: 'a', type_name: 'Starter' }],
      '/api/v1/sites': [site('s1', '2026-06-01T00:00:00Z'), site('hidden', '2026-05-01T00:00:00Z'), site('stale', '2025-01-01T00:00:00Z')],
      '/api/v1/sites/s1/deploys': [{ ...deploy('building', 's1', '2026-06-02T00:00:00Z'), state: 'building' }, deploy('new', 's1', '2026-06-01T00:00:00Z'), deploy('older', 's1', '2025-12-31T00:00:00Z')],
      '/api/v1/sites/hidden/deploys': 403,
    })
    const state = await loadYear('tok', 2026, { fetcher, sleep: async () => {}, onProgress: (s) => progress.push(`${s.phase}:${s.sitesRead}`) })
    expect(state.phase).toBe('done')
    expect(state.sitesTotal).toBe(3)
    expect(state.sitesActive).toBe(2)
    expect(state.sitesSkipped).toBe(1)
    expect(state.siteYears.map((s) => s.deploys.map((d) => d.id))).toEqual([['new']])
    expect(progress[0]).toBe('accounts:0')
    expect(progress.at(-1)).toBe('done:2')
  })

  it('keeps the year when one site errors, and says how many were left out', async () => {
    const fetcher = fakeApi({
      '/api/v1/accounts': [],
      '/api/v1/sites': [site('ok', '2026-06-01T00:00:00Z'), site('broken', '2026-05-01T00:00:00Z')],
      '/api/v1/sites/ok/deploys': [deploy('d1', 'ok', '2026-06-01T00:00:00Z')],
      '/api/v1/sites/broken/deploys': 500,
    })
    const state = await loadYear('tok', 2026, { fetcher, sleep: async () => {} })
    expect(state.phase).toBe('done')
    expect(state.sitesFailed).toBe(1)
    expect(state.siteYears.map((s) => s.site.id)).toEqual(['ok'])
  })

  it('still stops everything when a site read finds the sign-in revoked', async () => {
    const fetcher = fakeApi({
      '/api/v1/accounts': [],
      '/api/v1/sites': [site('a', '2026-06-01T00:00:00Z')],
      '/api/v1/sites/a/deploys': 401,
    })
    await expect(loadYear('tok', 2026, { fetcher, sleep: async () => {} })).rejects.toMatchObject({ code: 'unauthorized' })
  })

  it('stops on a revoked sign-in', async () => {
    const fetcher = fakeApi({ '/api/v1/accounts': 401 })
    await expect(loadYear('tok', 2026, { fetcher, sleep: async () => {} })).rejects.toMatchObject({ code: 'unauthorized' })
  })

  it('caps very large accounts at maxSites', async () => {
    const sites = Array.from({ length: 30 }, (_, i) => site(`s${i}`, `2026-0${1 + (i % 9)}-01T00:00:00Z`))
    const fetcher = fakeApi({ '/api/v1/accounts': [], '/api/v1/sites': sites })
    const state = await loadYear('tok', 2026, { fetcher, sleep: async () => {}, maxSites: 5 })
    expect(state.sitesPlanned).toBe(5)
    expect(state.sitesRead).toBe(5)
  })
})
