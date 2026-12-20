import { defineConfig } from '@playwright/test'
import { engines } from './tools/release/deviceCandidate'

const browserName = engines.find((engine) => engine === process.env.EMBER_ENGINE)
const port = process.env.EMBER_STORAGE_PORT
if (!browserName || !port || !/^\d+$/.test(port))
  throw Error('Use npm run check:storage to start the IndexedDB fixture')

export default defineConfig({
  testDir: './e2e-storage',
  forbidOnly: true,
  workers: 1,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:' + port,
    trace: 'retain-on-failure',
  },
  projects: [{ name: browserName, use: { browserName } }],
})
