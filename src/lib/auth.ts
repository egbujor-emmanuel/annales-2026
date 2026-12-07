import { AUTHORIZE_URL, REDIRECT_PATH, clientIdFor } from './config'

const TOKEN_KEY = 'annales.token'
const STATE_KEY = 'annales.state'

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function randomState(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(16))): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Implicit grant: Netlify returns the token in the URL fragment, which never reaches any server. */
export function buildAuthorizeUrl(origin: string, state: string): string | null {
  const clientId = clientIdFor(origin)
  if (!clientId) return null
  const params = new URLSearchParams({ client_id: clientId, response_type: 'token', redirect_uri: `${origin}${REDIRECT_PATH}`, state })
  return `${AUTHORIZE_URL}?${params.toString()}`
}

export function beginSignIn(origin: string, store: KeyValueStore): string | null {
  const state = randomState()
  const url = buildAuthorizeUrl(origin, state)
  if (url) store.setItem(STATE_KEY, state)
  return url
}

export type FragmentResult =
  | { kind: 'none' }
  | { kind: 'token'; token: string }
  | { kind: 'error'; reason: 'denied' | 'state_mismatch' | 'malformed' }

/** Reads `#access_token=…&state=…`, checks the state we stored, and consumes it either way. */
export function readFragment(hash: string, store: KeyValueStore): FragmentResult {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.has('error')) {
    store.removeItem(STATE_KEY)
    return { kind: 'error', reason: 'denied' }
  }
  const token = params.get('access_token')
  if (!token) return { kind: 'none' }
  const expected = store.getItem(STATE_KEY)
  store.removeItem(STATE_KEY)
  if (!expected || params.get('state') !== expected) return { kind: 'error', reason: 'state_mismatch' }
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) return { kind: 'error', reason: 'malformed' }
  return { kind: 'token', token }
}

export function saveToken(store: KeyValueStore, token: string): void {
  store.setItem(TOKEN_KEY, token)
}

export function loadToken(store: KeyValueStore): string | null {
  return store.getItem(TOKEN_KEY)
}

export function signOut(store: KeyValueStore): void {
  store.removeItem(TOKEN_KEY)
  store.removeItem(STATE_KEY)
}
