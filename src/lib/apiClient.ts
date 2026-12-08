import type { z } from 'zod'

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string }

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

/**
 * Calls our own /api/* functions. It never sees the Netlify token: it only sends JSON bodies built from
 * aggregates, with no credentials and no Authorization header (invariant 1, see THREAT_MODEL.md).
 */
export async function callApi<S extends z.ZodType>(
  path: `/api/${string}`,
  schema: S,
  body?: unknown,
  fetcher: Fetcher = (i, init) => fetch(i, init),
  signal?: AbortSignal,
): Promise<ApiResult<z.infer<S>>> {
  try {
    const res = await fetcher(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      signal,
    })
    const json: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const error = json && typeof json === 'object' && 'error' in json ? String((json as { error: unknown }).error) : 'http_error'
      return { ok: false, status: res.status, error }
    }
    const parsed = schema.safeParse(json)
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, status: res.status, error: 'bad_response' }
  } catch {
    return { ok: false, status: 0, error: 'network' }
  }
}

/** SHA-256 hex of the visitor's account ids, so the cohort can de-duplicate without ever holding an id. */
export async function accountDigest(accountIds: readonly string[]): Promise<string> {
  const data = new TextEncoder().encode([...accountIds].sort().join(','))
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}
