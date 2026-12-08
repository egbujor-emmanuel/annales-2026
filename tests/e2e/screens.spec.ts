import { test, expect } from '@playwright/test'
import { signedIn, stubNetlify } from './helpers'

/** Full-page captures of the film for visual review. Run with SHOTS=1; skipped in the normal suite. */
test.skip(!process.env.SHOTS, 'set SHOTS=1 to capture screens')

test('captures the film from the recorded year', async ({ page }, info) => {
  await stubNetlify(page)
  await signedIn(page)
  await page.goto('/year')
  await expect(page.getByText(/changed the most\.$/)).toBeVisible({ timeout: 30_000 })
  // Walk the page so lazy images load before the full-page capture.
  const height = await page.evaluate(() => document.body.scrollHeight)
  for (let y = 0; y < height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(120)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: `test-results/screens/year-${info.project.name}.png`, fullPage: true })
})

test('captures the before/after wipe on the probe redesign', async ({ page }, info) => {
  await stubNetlify(page)
  await signedIn(page)
  await page.goto('/year')
  const picker = page.getByLabel('Site')
  await expect(picker).toBeVisible({ timeout: 30_000 })
  const probe = await picker.locator('option', { hasText: 'probe-1796645684' }).textContent()
  await picker.selectOption({ label: (probe ?? '').trim() })
  const handle = page.getByRole('slider', { name: /^Compare probe-1796645684/ }).first()
  await handle.scrollIntoViewIfNeeded()
  await handle.focus()
  for (let i = 0; i < 2; i++) await page.keyboard.press('PageDown')
  const moment = page.locator('li', { has: handle })
  await expect.poll(() => moment.locator('img').evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0))).toBe(true)
  await moment.screenshot({ path: `test-results/screens/compare-${info.project.name}.png` })
})
