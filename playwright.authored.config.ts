import { defineConfig } from '@playwright/test'
import { engines } from './tools/release/deviceCandidate'
const browserName = engines.find((e) => e === process.env.EMBER_ENGINE)
const port = process.env.EMBER_AUTHORED_PORT
if (!browserName || !port || !/^\d+$/.test(port) || !process.env.EMBER_AUTHORED_DIR)
  throw Error('Run npm run check:authored to provide the two packaged clients and scenario inputs.')
export default defineConfig({
  testDir: './e2e-authored',
  forbidOnly: true,
  workers: 1,
  retries: 0,
  timeout: 150_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:' + port,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    actionTimeout: 15000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: browserName === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {},
  },
  projects: [{ name: browserName, use: { browserName } }],
})
