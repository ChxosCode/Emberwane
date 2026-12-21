import { defineConfig } from '@playwright/test'
import { engines } from './tools/release/deviceCandidate'

const browserName = engines.find((engine) => engine === process.env.EMBER_ENGINE)
const port = process.env.EMBER_M9_PORT
const timing = !!process.env.EMBER_M9_TIMING
if (!browserName || !port || !/^\d+$/.test(port) || (timing && browserName !== 'chromium'))
  throw Error('Run npm run check:m9 to serve the packaged application.')

export default defineConfig({
  testDir: './e2e-m9',
  ...(timing ? { testMatch: 'timing.spec.ts' } : { testIgnore: 'timing.spec.ts' }),
  forbidOnly: true,
  workers: 1,
  retries: 0,
  timeout: timing ? 25 * 60_000 : 150_000,
  expect: { timeout: 15000 },
  use: {
    baseURL: 'http://127.0.0.1:' + port,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: timing ? 2 : 1,
    reducedMotion: timing ? 'no-preference' : 'reduce',
    actionTimeout: 15_000,
    screenshot: 'only-on-failure',
    trace: timing ? 'off' : 'retain-on-failure',
    launchOptions:
      browserName !== 'chromium'
        ? {}
        : {
            args: timing
              ? [
                  '--enable-gpu',
                  ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
                ]
              : ['--enable-unsafe-swiftshader'],
          },
  },
  projects: [{ name: browserName, use: { browserName } }],
})
