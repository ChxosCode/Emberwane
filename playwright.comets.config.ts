import { defineConfig } from '@playwright/test'
import { engines } from './tools/release/deviceCandidate'

const browserName = engines.find((engine) => engine === process.env.EMBER_ENGINE)
const port = process.env.EMBER_COMET_PORT
if (!browserName || !port || !/^\d+$/.test(port))
  throw Error('Use npm run qualify:comets -- --integration to serve the candidate.')

export default defineConfig({
  testDir: './e2e-production',
  testMatch: 'comets.spec.ts',
  forbidOnly: true,
  retries: 0,
  workers: 1,
  use: {
    browserName,
    baseURL: 'http://127.0.0.1:' + port,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
})
