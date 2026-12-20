import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, firefox, webkit } from '@playwright/test'
import type { JSONReport } from '@playwright/test/reporter'
import type { Engine } from './deviceCandidate.ts'
import { pass, type Outcome, type Run } from './record.ts'

export async function checkEngine(
  run: Run,
  engine: Engine,
  options: {
    config: string
    env: NodeJS.ProcessEnv
    inspect: (report: JSONReport, engine: Engine) => Outcome
  },
) {
  let home: string | undefined
  try {
    const type = { chromium, firefox, webkit }[engine]
    const env: NodeJS.ProcessEnv = {}
    // Keep the macOS Firefox test profile and app data out of the user's
    // browser directories. Limit the temporary home to this engine.
    if (engine === 'firefox' && process.platform === 'darwin') {
      home = mkdtempSync(join(tmpdir(), 'emberwane-firefox-'))
      for (const sub of ['Library/Application Support', 'Downloads'])
        mkdirSync(join(home, sub), { recursive: true })
      env.CFFIXED_USER_HOME = home
    }
    const ready = await run.check(engine + '-graphics', async () => {
      if (!existsSync(type.executablePath()) && engine !== 'chromium')
        return { status: 'incomplete', detail: 'Install the pinned ' + engine + ' browser' }
      try {
        const browser = await type.launch({
          args: engine === 'chromium' ? ['--enable-unsafe-swiftshader'] : [],
          env: { ...process.env, ...env },
        })
        try {
          const version = browser.version()
          run.report.environment[engine] = version
          const page = await browser.newPage()
          const caps = await page.evaluate(() => {
            const gl = document
              .createElement('canvas')
              .getContext('webgl2', { alpha: true, antialias: false })
            return {
              maxTexture: gl?.getParameter(gl.MAX_TEXTURE_SIZE) as number | undefined,
              floatColor: !!gl?.getExtension('EXT_color_buffer_float'),
              halfFloatColor: !!gl?.getExtension('EXT_color_buffer_half_float'),
            }
          })
          if (!caps.maxTexture || caps.maxTexture < 4096)
            return {
              status: 'incomplete',
              detail: 'Test environment needs WebGL 2 and 4096 px textures',
              data: caps,
            }
          return pass(version + ' · WebGL 2 · ' + caps.maxTexture + ' px textures', caps)
        } finally {
          await browser.close()
        }
      } catch (error) {
        return {
          status: 'incomplete',
          detail: 'Test browser could not start or probe WebGL. ' + String(error).slice(0, 350),
        }
      }
    })
    if (!ready) return
    const file = join(run.dir, engine + '.json')
    await run.command(
      engine,
      [
        resolve('node_modules/.bin/playwright'),
        'test',
        '--config',
        options.config,
        '--reporter=list,json',
        '--output=' + join(run.dir, engine, 'results'),
      ],
      {
        env: {
          ...options.env,
          ...env,
          EMBER_ENGINE: engine,
          PLAYWRIGHT_JSON_OUTPUT_FILE: file,
          PLAYWRIGHT_JSON_ONLY_FAILURES: undefined,
          PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: join(run.dir, engine, 'last-run.json'),
        },
        inspect(_text, exit) {
          if (!existsSync(file)) return { status: 'incomplete', detail: 'Missing browser report' }
          const result = options.inspect(JSON.parse(readFileSync(file, 'utf8')), engine)
          if (exit !== 0 && result.status === 'pass') throw Error('Unsuccessful browser process')
          return result
        },
      },
    )
  } finally {
    if (home) rmSync(home, { recursive: true, maxRetries: 3 })
  }
}
