import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { explainRequest, sharePayload } from '../../src/lib/contract'
import { parseJson } from './http'

const post = (body: string, headers: Record<string, string> = {}): Request =>
  new Request('https://x.test/api', { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } })

describe('parseJson (invariant 1: no token ever reaches /api)', () => {
  const schema = z.object({ a: z.number() }).strict()

  it('refuses any request carrying an Authorization header', async () => {
    const res = await parseJson(post('{"a":1}', { authorization: 'Bearer abc' }), schema)
    expect(res.ok).toBe(false)
    if (!res.ok) expect((await res.response.json()).error).toBe('token_refused')
  })

  it('refuses a body that contains a Netlify personal token or a token field', async () => {
    for (const body of ['{"a":1,"x":"nfp_abcdefghijklmnopqrstuvwxyz"}', '{"access_token":"x"}', '{"token": "y"}']) {
      const res = await parseJson(post(body), schema)
      expect(res.ok).toBe(false)
      if (!res.ok) expect((await res.response.json()).error).toBe('token_refused')
    }
  })

  it('rejects non-POST, non-JSON, oversized and off-schema bodies', async () => {
    const get = await parseJson(new Request('https://x.test/api'), schema)
    expect(!get.ok && get.response.status).toBe(405)
    const bad = await parseJson(post('nope'), schema)
    expect(!bad.ok && bad.response.status).toBe(400)
    const big = await parseJson(post(JSON.stringify({ a: 'x'.repeat(20_000) })), schema)
    expect(!big.ok && big.response.status).toBe(413)
    const extra = await parseJson(post('{"a":1,"b":2}'), schema)
    expect(!extra.ok && extra.response.status).toBe(400)
  })

  it('accepts a valid body', async () => {
    expect(await parseJson(post('{"a":1}'), schema)).toEqual({ ok: true, value: { a: 1 } })
  })
})

describe('contract', () => {
  it('only forwards Netlify screenshot URLs to the model (no SSRF)', () => {
    const ok = 'https://d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/screenshot_2026-12-07-12-47-16-0000_udq7ar2kkc9jy3ot3u6ypjl3p.webp'
    expect(explainRequest.safeParse({ before: ok, after: ok }).success).toBe(true)
    for (const bad of ['http://d33wubrfki0l68.cloudfront.net/x.webp', 'https://evil.example/x.webp', 'https://d33wubrfki0l68.cloudfront.net.evil.example/x', 'not a url', 'https://169.254.169.254/latest', `${ok}?bust=1`, `${ok}#x`, 'https://d33wubrfki0l68.cloudfront.net/x.webp', 'https://user@d33wubrfki0l68.cloudfront.net/6b16aacea148d3eba6810bdc/a.webp']) {
      expect(explainRequest.safeParse({ before: ok, after: bad }).success).toBe(false)
    }
  })

  it('share records accept aggregates only', () => {
    const base = { year: 2026, siteName: 'a-site', total: 1, production: 1, failed: 0, activeDays: 1, busiestMonth: null, longestFailStreak: 0, frames: [], redesigns: [] }
    expect(sharePayload.safeParse(base).success).toBe(true)
    expect(sharePayload.safeParse({ ...base, email: 'x@y.z' }).success).toBe(false)
    expect(sharePayload.safeParse({ ...base, siteName: '<script>' }).success).toBe(false)
  })
})
