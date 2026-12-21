import { defineConfig } from '@playwright/test'
import { engines } from './tools/release/deviceCandidate'

const browserName = engines.find((engine) => engine === process.env.EMBER_ENGINE)
const port = process.env.EMBER_PERSISTENCE_PORT
if (!browserName || !port || !/^\d+$/.test(port) || !process.env.EMBER_TRANSFER_FILES)
  throw Error('Use npm run check:persistence to serve the two packaged clients')

export default defineConfig({
  testDir: './e2e-persistence',
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 150_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:' + port,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    actionTimeout: 15_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: browserName === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {},
  },
  projects: [{ name: browserName, use: { browserName } }],
})
