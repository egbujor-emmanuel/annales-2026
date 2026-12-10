import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { FAKE_TOKEN, signedIn, stubNetlify } from './helpers'

test.describe('start page', () => {
  test('shows the reel, the promise and one sign-in action, with no console errors', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Every Netlify deploy is a dated, photographed version')
    await expect(page.getByRole('button', { name: 'Sign in with Netlify' })).toBeVisible()
    const reel = page.getByRole('region', { name: /public sites on Netlify/ })
    await expect(reel).toBeVisible()
    await expect(reel.locator('canvas, img').first()).toBeAttached()
    await expect(page.getByText('Every frame is a real production deploy')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('sign-in goes to Netlify with the registered client and a state', async ({ page }) => {
    await page.route('https://app.netlify.com/**', (route) => route.fulfill({ status: 200, body: 'stub' }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in with Netlify' }).click()
    await page.waitForURL(/app\.netlify\.com\/authorize/)
    const url = new URL(page.url())
    expect(url.searchParams.get('client_id')).toBe('5woAF8X_alIRNh77aJA6T9hpIrTfOXB0m3AE861plwM')
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:8888/year')
    expect(url.searchParams.get('response_type')).toBe('token')
    expect(url.searchParams.get('state')).toMatch(/^[0-9a-f]{32}$/)
  })

  test('passes axe with no violations', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([])
  })

  test('with reduced motion there is no autoplay, only previous and next', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Previous' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0)
    await context.close()
  })
})

test.describe('the home reel', () => {
  test('plays real public deploys when signed out, each with its permanent address', async ({ page }) => {
    await page.goto('/')
    const reel = page.getByRole('region', { name: /public sites on Netlify/ })
    await expect(reel).toBeVisible()
    await expect(reel.getByRole('link', { name: 'Open this deploy' })).toHaveAttribute('href', /^https:\/\/[0-9a-f]{24}--[a-z0-9-]+\.netlify\.app$/)
    await expect(page.getByText('Every frame is a real production deploy of a public open-source site')).toBeVisible()
  })

  test('becomes the visitor’s own deploys once they are signed in', async ({ page }) => {
    await stubNetlify(page)
    await signedIn(page)
    await page.goto('/')
    const reel = page.getByRole('region', { name: /Your own deploys in/ })
    await expect(reel).toBeVisible()
    await expect(page.getByText('Every frame is one of your own deploys this year')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Play your whole year' })).toHaveAttribute('href', '/year')
    await expect(page.getByRole('button', { name: 'Sign in with Netlify' })).toHaveCount(0)
  })
})

test.describe('the film', () => {
  test('plays a real recorded year and never sends the token to /api', async ({ page }) => {
    const requests = await stubNetlify(page)
    await signedIn(page)
    await page.goto('/year')
    await expect(page.getByRole('heading', { level: 1, name: String(new Date().getFullYear()) })).toBeVisible()
    // Each act's heading is a sentence built from the recorded year.
    await expect(page.getByRole('heading', { name: /^It started on \d{1,2} \w+\.$/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /went through \d+ /, level: 2 })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^You shipped on \d+ days?\.$/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /changed its look|kept its look/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^\d+ deploys?, \d+ of them to production\.$/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /build failed this year|broke along the way/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Where your year sits among other builders.' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^And here’s where .+ ended up, on \d{1,2} \w+\.$/ })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Deploys by month' })).toBeAttached()

    const own = requests.filter((r) => new URL(r.url()).origin === 'http://localhost:8888')
    for (const r of own) {
      expect(r.headers()['authorization']).toBeUndefined()
      expect(r.postData() ?? '').not.toContain(FAKE_TOKEN)
    }
    const netlify = requests.filter((r) => r.url().startsWith('https://api.netlify.com/'))
    expect(netlify.length).toBeGreaterThan(0)
    for (const r of netlify) expect(r.headers()['authorization']).toBe(`Bearer ${FAKE_TOKEN}`)
  })

  test('the film passes axe with no violations', async ({ page }) => {
    await stubNetlify(page)
    await signedIn(page)
    await page.goto('/year')
    await expect(page.getByRole('heading', { name: /^You shipped on/ })).toBeVisible({ timeout: 30_000 })
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([])
  })

  test('finds the real dark redesign in the recorded probe screenshots', async ({ page }) => {
    await stubNetlify(page)
    await signedIn(page)
    await page.goto('/year')
    // The probe is not the busiest site, so this also exercises the site picker.
    const picker = page.getByLabel('Site')
    await expect(picker).toBeVisible({ timeout: 30_000 })
    const probe = await picker.locator('option', { hasText: 'probe-1796645684' }).textContent()
    await picker.selectOption({ label: (probe ?? '').trim() })
    await expect(page.getByText(/^On \d+ \w+ probe-1796645684 changed the most\.$/)).toBeVisible({ timeout: 30_000 })

    // The before/after wipe is a keyboard-operable slider that keeps both screenshots' alt text.
    const handle = page.getByRole('slider', { name: /^Compare probe-1796645684 before and after/ }).first()
    await expect(handle).toHaveAttribute('aria-valuenow', '50')
    await handle.focus()
    await page.keyboard.press('End')
    await expect(handle).toHaveAttribute('aria-valuenow', '100')
    await page.keyboard.press('Shift+ArrowLeft')
    await expect(handle).toHaveAttribute('aria-valuenow', '90')
    await expect(page.getByRole('img', { name: /^probe-1796645684 before, / }).first()).toBeAttached()
  })

  test('ignores a sign-in it did not start', async ({ page }) => {
    await page.goto('/year#access_token=abcdefghijklmnopqrstuvwxyz&state=forged')
    await expect(page.getByText('That sign-in didn’t start on this page')).toBeVisible()
    expect(page.url()).not.toContain('access_token')
    expect(await page.evaluate(() => window.sessionStorage.getItem('annales.token'))).toBeNull()
  })

  test('asks to sign in again when Netlify rejects the token', async ({ page }) => {
    await page.route('https://api.netlify.com/api/v1/**', (route) =>
      route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, body: '{}' }),
    )
    await signedIn(page)
    await page.goto('/year')
    await expect(page.getByText('Your Netlify sign-in has ended')).toBeVisible()
  })
})

test('a short history plays in place and can be paused', async ({ page }) => {
  await stubNetlify(page)
  await signedIn(page)
  await page.goto('/year')
  const pause = page.getByRole('button', { name: 'Pause' })
  await expect(pause).toBeVisible({ timeout: 30_000 })
  await pause.click()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
})

test.describe('other pages', () => {
  test('judges path, how it works and llms.txt are reachable', async ({ page }) => {
    await page.goto('/judges')
    await expect(page.getByRole('heading', { name: 'Judges, start here' })).toBeVisible()
    await page.goto('/how')
    await expect(page.getByRole('heading', { name: 'Where AI is used' })).toBeVisible()
    const llms = await page.request.get('/llms.txt')
    expect(await llms.text()).toContain('# Annales')
  })

  test('publishes an OpenAPI description generated from the contract', async ({ page }) => {
    const res = await page.request.get('/api/openapi.json')
    expect(res.ok()).toBe(true)
    const doc = (await res.json()) as { openapi: string; paths: Record<string, unknown> }
    expect(doc.openapi).toBe('3.1.0')
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/api/cohort', '/api/classify', '/api/explain', '/api/share', '/api/health']))
  })

  test('an unknown record says so', async ({ page }) => {
    await page.route('**/api/share/AAAAAAAAAA', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' }))
    await page.goto('/r/AAAAAAAAAA')
    await expect(page.getByText('There’s no record at this address.')).toBeVisible()
  })
})
