import { describe, expect, it, vi } from 'vitest'
import { MAX_WAIT_MS, NetlifyApiError, computeDelayMs, listDeploysSince, netlifyGet, parseNextLink } from './netlifyApi'
import type { Deploy } from './types'

function deploy(id: string, created_at: string): Deploy {
  return {
    id,
    site_id: 's1',
    state: 'ready',
    context: 'production',
    created_at,
    published_at: created_at,
    title: null,
    error_message: null,
    screenshot_url: null,
    branch: 'main',
    commit_ref: null,
    framework: null,
    deploy_ssl_url: null,
  }
}

function jsonResponse(body: unknown, headers: Record<string, string> = {}, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
}

describe('parseNextLink', () => {
  it('returns the next url from a Link header', () => {
    const link = '<https://api.netlify.com/api/v1/sites?page=2&per_page=100>; rel="next", <https://api.netlify.com/api/v1/sites?page=9>; rel="last"'
    expect(parseNextLink(link)).toBe('https://api.netlify.com/api/v1/sites?page=2&per_page=100')
  })

  it('returns null when there is no next page', () => {
    expect(parseNextLink('<https://x/y?page=1>; rel="first"')).toBeNull()
    expect(parseNextLink(null)).toBeNull()
  })
})

describe('computeDelayMs', () => {
  it('does not wait while headroom is above 10%', () => {
    expect(computeDelayMs({ limit: 500, remaining: 400, resetEpochSec: 1000, nowMs: 900_000 })).toBe(0)
  })

  it('waits until reset when remaining drops to 10% or less', () => {
    expect(computeDelayMs({ limit: 500, remaining: 50, resetEpochSec: 1000, nowMs: 990_000 })).toBe(10_000)
  })

  it('never returns a negative delay', () => {
    expect(computeDelayMs({ limit: 500, remaining: 0, resetEpochSec: 10, nowMs: 50_000 })).toBe(0)
  })

  it('treats missing headers as no wait', () => {
    expect(computeDelayMs({ limit: null, remaining: null, resetEpochSec: null, nowMs: 1 })).toBe(0)
  })
})

describe('netlifyGet', () => {
  it('sends the bearer token only to api.netlify.com', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse([]))
    await netlifyGet('https://api.netlify.com/api/v1/sites', 'tok', { fetcher, sleep: async () => {} })
    const init = fetcher.mock.calls[0][1] as RequestInit
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
  })

  it('refuses to send the token to any other host', async () => {
    const fetcher = vi.fn()
    await expect(netlifyGet('https://evil.example/api', 'tok', { fetcher, sleep: async () => {} })).rejects.toThrow('refused_host')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('retries after a 429 using Retry-After', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { 'retry-after': '2' }, 429))
      .mockResolvedValueOnce(jsonResponse([{ id: 'a' }]))
    const result = await netlifyGet<{ id: string }[]>('https://api.netlify.com/api/v1/sites', 't', { fetcher, sleep })
    expect(result.data).toEqual([{ id: 'a' }])
    expect(sleep).toHaveBeenCalledWith(2000)
  })

  it('never waits longer than the cap, whatever Retry-After says', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { 'retry-after': '86400' }, 429))
      .mockResolvedValueOnce(jsonResponse([]))
    await netlifyGet('https://api.netlify.com/api/v1/sites', 't', { fetcher, sleep })
    expect(sleep).toHaveBeenCalledWith(MAX_WAIT_MS)
  })

  it('retries a request that never got a response, then throws a typed network error', async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await netlifyGet('https://api.netlify.com/api/v1/sites', 't', { fetcher, sleep: async () => {} }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(NetlifyApiError)
    expect((err as NetlifyApiError).code).toBe('network')
    expect(fetcher).toHaveBeenCalledTimes(5)
  })

  it('turns a body that is not JSON into a typed error', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }))
    await expect(netlifyGet('https://api.netlify.com/api/v1/sites', 't', { fetcher, sleep: async () => {} })).rejects.toThrow('http_error')
  })

  it('throws a typed error on 401', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({}, {}, 401))
    await expect(netlifyGet('https://api.netlify.com/api/v1/sites', 't', { fetcher, sleep: async () => {} })).rejects.toThrow('unauthorized')
  })
})

describe('listDeploysSince', () => {
  it('follows pages and stops once deploys are older than the cut-off', async () => {
    const page1 = [deploy('d1', '2026-11-01T00:00:00Z'), deploy('d2', '2026-06-01T00:00:00Z')]
    const page2 = [deploy('d3', '2026-01-02T00:00:00Z'), deploy('d4', '2025-12-30T00:00:00Z')]
    const page3 = [deploy('d5', '2025-11-01T00:00:00Z')]
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(page1, { link: '<https://api.netlify.com/api/v1/sites/s1/deploys?page=2>; rel="next"' }))
      .mockResolvedValueOnce(jsonResponse(page2, { link: '<https://api.netlify.com/api/v1/sites/s1/deploys?page=3>; rel="next"' }))
      .mockResolvedValueOnce(jsonResponse(page3))
    const got = await listDeploysSince('s1', '2026-01-01T00:00:00Z', 't', { fetcher, sleep: async () => {} })
    expect(got.map((d) => d.id)).toEqual(['d1', 'd2', 'd3'])
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
