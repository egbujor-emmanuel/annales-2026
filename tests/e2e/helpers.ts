import type { Page, Request } from '@playwright/test'
import fixture from './fixtures/netlify.json' with { type: 'json' }

export const FAKE_TOKEN = 'e2e-token-0123456789abcdefghij'

/**
 * Replays real Netlify API responses (recorded from our own account) at the network boundary,
 * and records every request so tests can assert where the token went.
 */
export async function stubNetlify(page: Page): Promise<Request[]> {
  const seen: Request[] = []
  page.on('request', (r) => seen.push(r))
  await page.route('https://api.netlify.com/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    const json = (body: unknown): Promise<void> => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
    if (path === '/accounts') return json(fixture.accounts)
    if (path === '/sites') return json(fixture.sites)
    const deploys = path.match(/^\/sites\/([^/]+)\/deploys$/)
    if (deploys) return json((fixture.deploys as Record<string, unknown[]>)[deploys[1]] ?? [])
    if (/^\/[^/]+\/members$/.test(path)) return json(fixture.members)
    return route.fulfill({ status: 404, body: '{}' })
  })
  return seen
}

export async function signedIn(page: Page): Promise<void> {
  await page.addInitScript((token) => window.sessionStorage.setItem('annales.token', token), FAKE_TOKEN)
}
