import type { z } from 'zod'
import type { ApiErrorCode } from '../../src/lib/contract'

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } })
}

export function fail(code: ApiErrorCode, status: number, detail?: string): Response {
  return json({ error: code, ...(detail ? { detail } : {}) }, status)
}

const MAX_BODY_BYTES = 16_384

export type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response }

/**
 * Invariant 1: the visitor's Netlify token never reaches our functions. Any request that carries
 * an Authorization header or a token-looking field is refused before it is read further.
 */
export function refuseTokens(req: Request): Response | null {
  if (req.headers.has('authorization')) return fail('token_refused', 400, 'This API never accepts a Netlify token.')
  return null
}

export async function parseJson<S extends z.ZodType>(req: Request, schema: S): Promise<Parsed<z.infer<S>>> {
  if (req.method !== 'POST') return { ok: false, response: fail('method_not_allowed', 405) }
  const refused = refuseTokens(req)
  if (refused) return { ok: false, response: refused }
  const text = await req.text()
  if (text.length > MAX_BODY_BYTES) return { ok: false, response: fail('bad_request', 413, 'Body too large.') }
  if (/nfp_[A-Za-z0-9]{20,}|"(access_)?token"\s*:/.test(text)) {
    return { ok: false, response: fail('token_refused', 400, 'This API never accepts a Netlify token.') }
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, response: fail('bad_request', 400, 'Body is not JSON.') }
  }
  const result = schema.safeParse(raw)
  if (!result.success) return { ok: false, response: fail('bad_request', 400, result.error.issues[0]?.message ?? 'Invalid body.') }
  return { ok: true, value: result.data }
}
