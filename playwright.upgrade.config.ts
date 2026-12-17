import { defineConfig } from '@playwright/test'
import development from './playwright.config'
export default defineConfig({
  testDir: './e2e-upgrade',
  forbidOnly: true,
  timeout: 60000,
  workers: 1,
  use: {
    browserName: 'chromium',
    launchOptions: development.use!.launchOptions!,
    screenshot: 'only-on-failure',
  },
})
