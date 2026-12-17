import { defineConfig } from '@playwright/test'
import development from './playwright.config'

// Exercise the hashed JS and CSS delivered to visitors, without Vite's
// development transformations or the synthetic shower and capture routes.
const baseURL = 'http://127.0.0.1:4193'
export default defineConfig({
  testDir: './e2e-production',
  use: { ...development.use, baseURL },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4193 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})
