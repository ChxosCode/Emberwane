import { defineConfig } from '@playwright/test'
import production from './playwright.production.config'

const mount = '/Emberwane/'
const baseURL = 'http://127.0.0.1:4193' + mount
export default defineConfig({
  forbidOnly: true,
  testDir: './e2e-pages',
  use: { ...production.use, baseURL, reducedMotion: 'reduce' },
  webServer: {
    command: 'node tools/release/serve.ts ' + mount,
    url: baseURL,
    reuseExistingServer: false,
  },
})
