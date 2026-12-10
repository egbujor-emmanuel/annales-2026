import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { accountDigest, callApi, failureText } from './apiClient'

describe('callApi (invariant 1)', () => {
  it('sends no Authorization header and no credentials', async () => {
    let seen: RequestInit | undefined
    const res = await callApi('/api/x', z.object({ ok: z.boolean() }), { a: 1 }, async (_url, init) => {
      seen = init
      return new Response('{"ok":true}', { status: 200 })
    })
    expect(res).toEqual({ ok: true, data: { ok: true } })
    expect(new Headers(seen?.headers).has('authorization')).toBe(false)
    expect(seen?.credentials).toBe('omit')
    expect(seen?.method).toBe('POST')
  })

  it('reports server errors, bad shapes and network failures without throwing', async () => {
    const schema = z.object({ ok: z.boolean() })
    expect(await callApi('/api/x', schema, undefined, async () => new Response('{"error":"ai_paused"}', { status: 503 }))).toEqual({
      ok: false,
      status: 503,
      error: 'ai_paused',
    })
    expect(await callApi('/api/x', schema, undefined, async () => new Response('{"nope":1}', { status: 200 }))).toEqual({
      ok: false,
      status: 200,
      error: 'bad_response',
    })
    expect(await callApi('/api/x', schema, undefined, async () => Promise.reject(new Error('down')))).toEqual({ ok: false, status: 0, error: 'network' })
  })

  it('always sends a signal, so a stalled request is given up instead of hanging forever', async () => {
    let seen: AbortSignal | null | undefined
    const caller = new AbortController()
    await callApi(
      '/api/x',
      z.object({ ok: z.boolean() }),
      undefined,
      async (_url, init) => {
        seen = init?.signal
        return new Response('{"ok":true}', { status: 200 })
      },
      caller.signal,
    )
    expect(seen).toBeInstanceOf(AbortSignal)
    caller.abort()
    expect(seen?.aborted).toBe(true)
  })

  it('reports a request that ends by abort as a network failure', async () => {
    const res = await callApi(
      '/api/x',
      z.object({ ok: z.boolean() }),
      undefined,
      (_url, init) => {
        return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('timed out', 'TimeoutError'))))
      },
      AbortSignal.timeout(20),
    )
    expect(res).toEqual({ ok: false, status: 0, error: 'network' })
  })

  it('digests account ids order-independently', async () => {
    const a = await accountDigest(['b', 'a'])
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(await accountDigest(['a', 'b'])).toBe(a)
  })
})

describe('failureText', () => {
  it('only suggests a retry when one can work', () => {
    expect(failureText(400, 'The record wasn’t saved')).toMatch(/won’t help/)
    expect(failureText(429, 'x')).toMatch(/Wait a minute/)
    expect(failureText(503, 'x')).toMatch(/paused/)
    expect(failureText(0, 'x')).toMatch(/connection/)
    expect(failureText(500, 'x')).toMatch(/Try again in a minute/)
  })
})
