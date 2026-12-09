import { describe, expect, it } from 'vitest'
import { filmCanStart, loadYear, type LoadState } from './loader'
import type { Deploy, Site } from './types'

const YEAR = 2026
const DAY = 86_400_000

const site = (id: string, updated: number): Site => ({
  id,
  name: id,
  url: null,
  ssl_url: null,
  screenshot_url: null,
  updated_at: new Date(updated).toISOString(),
  created_at: '2020-01-01T00:00:00Z',
  account_slug: 'team',
  account_name: 'Team',
})

/** `count` deploys spread evenly from `from` to `to`, newest first, each with a screenshot. */
function deploys(siteId: string, count: number, from: number, to: number): Deploy[] {
  return Array.from({ length: count }, (_, i) => {
    const t = to - ((to - from) * i) / Math.max(1, count - 1)
    return {
      id: `${siteId}-${i}`,
      site_id: siteId,
      state: 'ready',
      context: 'production',
      created_at: new Date(t).toISOString(),
      published_at: null,
      title: null,
      error_message: null,
      screenshot_url: `https://d33wubrfki0l68.cloudfront.net/${'a'.repeat(24)}/s${i}.webp`,
      branch: 'main',
      commit_ref: null,
      framework: null,
      deploy_ssl_url: null,
    }
  })
}

/** A paginating fake of api.netlify.com that counts every request. */
function bigAccount() {
  const start = Date.UTC(YEAR, 0, 1)
  const end = Date.UTC(YEAR, 11, 1)
  const sites = Array.from({ length: 24 }, (_, i) => site(`s${i}`, end - i * DAY))
  const bySite = new Map<string, Deploy[]>()
  // s0 is a monster: 5,000 deploys this year plus 2,000 from last year that must never be paged through.
  bySite.set('s0', [...deploys('s0', 5000, start, end), ...deploys('old', 2000, start - 365 * DAY, start - DAY)])
  for (let i = 1; i < 24; i += 1) bySite.set(`s${i}`, deploys(`s${i}`, 300, start, end))
  const requests: string[] = []
  const fetcher = async (input: string): Promise<Response> => {
    requests.push(input)
    const url = new URL(input)
    const json = (body: unknown, link?: string): Response =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json', ...(link ? { link } : {}) } })
    if (url.pathname === '/api/v1/accounts') return json([{ id: 'acc', name: 'Team', slug: 'team', type_name: 'Pro' }])
    if (url.pathname === '/api/v1/sites') return json(sites)
    const m = url.pathname.match(/^\/api\/v1\/sites\/([^/]+)\/deploys$/)
    if (!m) return new Response('{}', { status: 404 })
    const all = bySite.get(m[1]) ?? []
    const page = Number(url.searchParams.get('page') ?? '1')
    const per = Number(url.searchParams.get('per_page') ?? '100')
    const slice = all.slice((page - 1) * per, page * per)
    const next = page * per < all.length ? `<https://api.netlify.com${url.pathname}?per_page=${per}&page=${page + 1}>; rel="next"` : undefined
    return json(slice, next)
  }
  return { fetcher, requests }
}

describe('loader at scale', () => {
  it('starts the film long before a 24-site, 5,000-deploy account is fully read', async () => {
    const { fetcher, requests } = bigAccount()
    let requestsAtFilmStart: number | null = null
    let readingUpdates = 0
    const final: LoadState = await loadYear('tok', YEAR, {
      fetcher,
      sleep: async () => {},
      onProgress: (s) => {
        if (s.reading) readingUpdates += 1
        if (requestsAtFilmStart === null && filmCanStart(s)) requestsAtFilmStart = requests.length
      },
    })

    expect(final.phase).toBe('done')
    expect(final.siteYears).toHaveLength(24)
    expect(final.siteYears[0].site.id).toBe('s0')
    expect(final.siteYears[0].deploys).toHaveLength(5000)

    // s0 needs 51 pages (the 51st reaches back past 1 January), every other site 3. Nothing from last year is paged.
    const s0Pages = requests.filter((r) => r.includes('/sites/s0/')).length
    expect(s0Pages).toBe(51)
    expect(requests.length).toBe(2 + 51 + 23 * 3)

    // The film can start after a handful of requests, not after all 122.
    expect(requestsAtFilmStart).not.toBeNull()
    expect(requestsAtFilmStart as unknown as number).toBeLessThan(15)
    // The loading scene got per-page progress from the monster site.
    expect(readingUpdates).toBeGreaterThan(50)
  }, 30_000)
})
