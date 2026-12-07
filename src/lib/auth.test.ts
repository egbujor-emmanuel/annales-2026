import { describe, expect, it } from 'vitest'
import { beginSignIn, buildAuthorizeUrl, loadToken, randomState, readFragment, saveToken, signOut, type KeyValueStore } from './auth'

function memory(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
}

const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345'

describe('auth', () => {
  it('builds the implicit-grant URL with the registered client and redirect', () => {
    const url = new URL(buildAuthorizeUrl('https://tabula-k7r2.netlify.app', 'st') as string)
    expect(url.origin + url.pathname).toBe('https://app.netlify.com/authorize')
    expect(url.searchParams.get('response_type')).toBe('token')
    expect(url.searchParams.get('redirect_uri')).toBe('https://tabula-k7r2.netlify.app/year')
    expect(url.searchParams.get('client_id')).toBe('1_0wITMmOD4sRrdnVJuta9e-WvkLdZiFYl-y_bRg57A')
    expect(url.searchParams.get('state')).toBe('st')
  })

  it('uses the localhost app on localhost and refuses unknown origins', () => {
    expect(buildAuthorizeUrl('http://localhost:8888', 's')).toContain('client_id=5woAF8X_')
    expect(buildAuthorizeUrl('https://evil.example', 's')).toBeNull()
  })

  it('accepts a token only when the state matches, and consumes the state', () => {
    const store = memory()
    const url = new URL(beginSignIn('https://tabula-k7r2.netlify.app', store) as string)
    const state = url.searchParams.get('state')
    expect(readFragment(`#access_token=${TOKEN}&token_type=Bearer&state=${state}`, store)).toEqual({ kind: 'token', token: TOKEN })
    expect(store.data.size).toBe(0)
    expect(readFragment(`#access_token=${TOKEN}&state=${state}`, store)).toEqual({ kind: 'error', reason: 'state_mismatch' })
  })

  it('rejects forged, denied and malformed returns', () => {
    const store = memory()
    store.setItem('annales.state', 'good')
    expect(readFragment(`#access_token=${TOKEN}&state=bad`, store)).toEqual({ kind: 'error', reason: 'state_mismatch' })
    expect(readFragment('#error=access_denied', store)).toEqual({ kind: 'error', reason: 'denied' })
    store.setItem('annales.state', 'good')
    expect(readFragment('#access_token=<script>&state=good', store)).toEqual({ kind: 'error', reason: 'malformed' })
    expect(readFragment('', store)).toEqual({ kind: 'none' })
  })

  it('stores, loads and clears the token', () => {
    const store = memory()
    saveToken(store, TOKEN)
    expect(loadToken(store)).toBe(TOKEN)
    signOut(store)
    expect(loadToken(store)).toBeNull()
  })

  it('makes 32-hex states', () => {
    expect(randomState()).toMatch(/^[0-9a-f]{32}$/)
    expect(randomState(new Uint8Array(16))).toBe('0'.repeat(32))
  })
})
