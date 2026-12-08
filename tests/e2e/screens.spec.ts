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
