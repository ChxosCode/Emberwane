import { defineConfig } from '@playwright/test'
import { engines, mounts } from './tools/release/deviceCandidate'

const browserName = engines.find((engine) => engine === process.env.EMBER_ENGINE)
if (!browserName) throw Error('Use npm run check:browsers with a verified pair of builds')

export default defineConfig({
  testDir: './e2e-browsers',
  forbidOnly: true,
  workers: 1,
  retries: 0,
  use: {
    browserName,
    screenshot: 'only-on-failure',
    launchOptions: browserName === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {},
  },
  projects: Object.entries(mounts).map(([name, base]) => {
    const port = process.env['EMBER_PORT_' + name]
    if (!port || !/^\d+$/.test(port)) throw Error('Missing local candidate port')
    return { name: browserName + '-' + name, use: { baseURL: 'http://127.0.0.1:' + port + base } }
  }),
})
