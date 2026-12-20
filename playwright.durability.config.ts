import { defineConfig } from '@playwright/test'

const port = Number(process.env.EMBER_DURABILITY_PORT ?? 4195)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid durability port')
const baseURL = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: './e2e-durability',
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: { baseURL, browserName: 'chromium' },
  webServer: {
    command: 'node tools/release/serve.ts / ' + port,
    url: baseURL,
    reuseExistingServer: false,
  },
})
