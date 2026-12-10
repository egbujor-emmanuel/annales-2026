import type { z } from 'zod'

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string }

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

/** Longer than any of our functions may run; a request still open after this has stalled and is given up. */
export const API_TIMEOUT_MS = 45_000

/** The caller's signal joined with the timeout, so either one cancels the request. */
function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal | undefined {
  if (typeof AbortSignal === 'undefined' || typeof AbortSignal.timeout !== 'function') return signal
  const timeout = AbortSignal.timeout(ms)
  if (!signal) return timeout
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal
}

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
      signal: withTimeout(signal, API_TIMEOUT_MS),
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

/**
 * What to tell the visitor when one of our endpoints refuses or fails, so retry advice is only given when a retry can work.
 * `what` names the thing that wasn't done, e.g. "The record wasn’t saved".
 */
export function failureText(status: number, what: string): string {
  if (status === 0) return `${what}: Annales couldn’t be reached. Check your connection and try again.`
  if (status === 400 || status === 413 || status === 422) return `${what}: Annales refused it as it stands, so trying again won’t help.`
  if (status === 429) return `${what}: too many requests from this network. Wait a minute, then try again.`
  if (status === 503) return `${what}: this part of Annales is paused right now. Try again later.`
  return `${what}: Annales didn’t answer. Try again in a minute.`
}
