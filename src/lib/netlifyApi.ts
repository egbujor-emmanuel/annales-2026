import type { Account, Deploy, Member, Site } from './types'

export const API_ORIGIN = 'https://api.netlify.com'
const HEADROOM = 0.1
const MAX_RETRIES = 4
const PER_PAGE = 100
/** One request may hang this long before it is abandoned and retried. */
const REQUEST_TIMEOUT_MS = 20_000
/** Never wait longer than this on a Retry-After or rate-limit reset, whatever the header says. */
export const MAX_WAIT_MS = 65_000

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

export interface NetlifyClientOptions {
  fetcher?: Fetcher
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

export interface RateState {
  limit: number | null
  remaining: number | null
  resetEpochSec: number | null
  nowMs: number
}

export interface NetlifyResult<T> {
  data: T
  next: string | null
}

export class NetlifyApiError extends Error {
  readonly code: 'unauthorized' | 'refused_host' | 'rate_limited' | 'http_error' | 'network'
  readonly status: number | null

  constructor(code: NetlifyApiError['code'], status: number | null = null) {
    super(code)
    this.code = code
    this.status = status
  }
}

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Extract the rel="next" URL from an RFC 8288 Link header. */
export function parseNextLink(link: string | null): string | null {
  if (!link) return null
  for (const part of link.split(',')) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="?next"?/)
    if (match) return match[1]
  }
  return null
}

/** Milliseconds to wait before the next request so we keep >= 10% of the rate limit spare. */
export function computeDelayMs({ limit, remaining, resetEpochSec, nowMs }: RateState): number {
  if (limit === null || remaining === null || resetEpochSec === null) return 0
  if (remaining > limit * HEADROOM) return 0
  return Math.min(MAX_WAIT_MS, Math.max(0, resetEpochSec * 1000 - nowMs))
}

function headerNumber(res: Response, name: string): number | null {
  const raw = res.headers.get(name)
  if (raw === null) return null
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
}

/** GET a Netlify API URL with the visitor's token. The token is only ever sent to api.netlify.com. */
export async function netlifyGet<T>(url: string, token: string, opts: NetlifyClientOptions = {}): Promise<NetlifyResult<T>> {
  if (new URL(url).origin !== API_ORIGIN) throw new NetlifyApiError('refused_host')
  const fetcher = opts.fetcher ?? ((input, init) => fetch(input, init))
  const sleep = opts.sleep ?? defaultSleep
  const now = opts.now ?? (() => Date.now())

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const res = await fetchOnce(fetcher, url, token)
    if (res === null) {
      // Offline, DNS, CORS or a hung request: back off and try again, then give up with a typed error.
      if (attempt === MAX_RETRIES) throw new NetlifyApiError('network')
      await sleep(Math.min(MAX_WAIT_MS, 1000 * 2 ** attempt))
      continue
    }
    if (res.status === 401 || res.status === 403) throw new NetlifyApiError('unauthorized', res.status)
    if (res.status === 429) {
      const retryAfter = headerNumber(res, 'retry-after') ?? 2 ** attempt
      await sleep(Math.min(MAX_WAIT_MS, Math.max(0, retryAfter * 1000)))
      continue
    }
    if (!res.ok) throw new NetlifyApiError('http_error', res.status)
    const delay = computeDelayMs({
      limit: headerNumber(res, 'x-ratelimit-limit'),
      remaining: headerNumber(res, 'x-ratelimit-remaining'),
      resetEpochSec: headerNumber(res, 'x-ratelimit-reset'),
      nowMs: now(),
    })
    let data: T
    try {
      data = (await res.json()) as T
    } catch {
      throw new NetlifyApiError('http_error', res.status)
    }
    if (delay > 0) await sleep(delay)
    return { data, next: parseNextLink(res.headers.get('link')) }
  }
  throw new NetlifyApiError('rate_limited', 429)
}

/** One attempt with a timeout. null means the request never produced a response. */
async function fetchOnce(fetcher: Fetcher, url: string, token: string): Promise<Response | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetcher(url, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function collectAll<T>(
  firstUrl: string,
  token: string,
  opts: NetlifyClientOptions,
  stop?: (page: T[]) => boolean,
  onPage?: (soFar: readonly T[]) => void,
): Promise<T[]> {
  const out: T[] = []
  let url: string | null = firstUrl
  while (url) {
    const page: NetlifyResult<T[]> = await netlifyGet<T[]>(url, token, opts)
    out.push(...page.data)
    onPage?.(out)
    if (stop?.(page.data)) break
    url = page.next
  }
  return out
}

export function listAccounts(token: string, opts: NetlifyClientOptions = {}): Promise<Account[]> {
  return collectAll<Account>(`${API_ORIGIN}/api/v1/accounts`, token, opts)
}

export function listSites(token: string, opts: NetlifyClientOptions = {}): Promise<Site[]> {
  return collectAll<Site>(`${API_ORIGIN}/api/v1/sites?filter=all&per_page=${PER_PAGE}`, token, opts)
}

/**
 * Deploys for one site, newest first, stopping at the first page that reaches back past `sinceIso`.
 * `onPage` sees the in-period deploys read so far after every page, for progressive display.
 */
export async function listDeploysSince(
  siteId: string,
  sinceIso: string,
  token: string,
  opts: NetlifyClientOptions = {},
  onPage?: (soFar: Deploy[]) => void,
): Promise<Deploy[]> {
  const since = Date.parse(sinceIso)
  const inPeriod = (ds: readonly Deploy[]): Deploy[] => ds.filter((d) => Date.parse(d.created_at) >= since)
  const url = `${API_ORIGIN}/api/v1/sites/${encodeURIComponent(siteId)}/deploys?per_page=${PER_PAGE}`
  const all = await collectAll<Deploy>(
    url,
    token,
    opts,
    (page) => page.some((d) => Date.parse(d.created_at) < since),
    onPage && ((soFar) => onPage(inPeriod(soFar))),
  )
  return inPeriod(all)
}

/** The newest page of a site's deploys (up to 100): enough for a teaser, without reading the whole year. */
export async function listRecentDeploys(siteId: string, token: string, opts: NetlifyClientOptions = {}): Promise<Deploy[]> {
  const url = `${API_ORIGIN}/api/v1/sites/${encodeURIComponent(siteId)}/deploys?per_page=${PER_PAGE}`
  return (await netlifyGet<Deploy[]>(url, token, opts)).data
}

export function listMembers(accountSlug: string, token: string, opts: NetlifyClientOptions = {}): Promise<Member[]> {
  return collectAll<Member>(`${API_ORIGIN}/api/v1/${encodeURIComponent(accountSlug)}/members`, token, opts)
}
