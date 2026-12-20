import { defineConfig } from '@playwright/test'
import { engines } from './tools/release/deviceCandidate'

const browserName = engines.find((engine) => engine === process.env.EMBER_ENGINE)
const port = process.env.EMBER_REPLAY_PORT
if (!browserName || !port || !/^\d+$/.test(port))
  throw Error('Use npm run check:replay to start the scenario fixture')

export default defineConfig({
  testDir: './e2e-replay',
  forbidOnly: true,
  workers: 1,
  retries: 0,
  timeout: 90_000,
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
