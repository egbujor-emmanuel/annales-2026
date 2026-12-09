import { defineConfig, devices } from '@playwright/test'

// Some networks answer plain DNS for Netlify's screenshot CDN with NXDOMAIN. PW_HOST_RULES passes Chromium a
// --host-resolver-rules value (e.g. "MAP d33wubrfki0l68.cloudfront.net 143.204.51.156") so the real screenshots still load.
const hostRules = process.env.PW_HOST_RULES ? [`--host-resolver-rules=${process.env.PW_HOST_RULES}`] : []

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:8888',
    trace: 'retain-on-failure',
    launchOptions: { args: hostRules },
  },
  webServer: {
    command: 'netlify serve --port 8888',
    url: 'http://localhost:8888',
    reuseExistingServer: true,
    timeout: 240_000,
  },
  projects: [
    { name: 'mobile-390', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome', viewport: { width: 390, height: 844 } } },
    { name: 'tablet-768', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome', viewport: { width: 768, height: 1024 } } },
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome', viewport: { width: 1440, height: 900 } } },
  ],
})
