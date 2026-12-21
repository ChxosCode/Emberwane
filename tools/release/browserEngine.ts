import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, firefox, webkit } from '@playwright/test'
import type { JSONReport } from '@playwright/test/reporter'
import { engines, type Engine } from './deviceCandidate.ts'
import { pass, type Outcome, type Run } from './record.ts'

interface EngineOptions {
  config: string
  stage?: string
  env: NodeJS.ProcessEnv
  graphics?: boolean
  inspect: (report: JSONReport, engine: Engine) => Outcome
}

export async function checkEngines(run: Run, options: EngineOptions) {
  let home: string | undefined
  try {
    for (const engine of engines) {
      const env: NodeJS.ProcessEnv = {}
      if (engine === 'firefox' && process.platform === 'darwin') {
        // If macOS creates a standard folder itself it can install a deny-delete
        // ACL. Provide all three before launching the isolated Firefox profile.
        home = mkdtempSync(join(tmpdir(), 'emberwane-firefox-'))
        for (const sub of ['Library/Application Support', 'Downloads', 'Documents'])
          mkdirSync(join(home, sub), { recursive: true })
        env.CFFIXED_USER_HOME = home
      }
      await checkEngine(run, engine, env, options)
    }
  } finally {
    if (home) rmSync(home, { recursive: true, maxRetries: 3 })
  }
}

async function checkEngine(
  run: Run,
  engine: Engine,
  env: NodeJS.ProcessEnv,
  options: EngineOptions,
) {
  const id = options.stage ? options.stage + '-' + engine : engine
  const type = { chromium, firefox, webkit }[engine]
  const graphics = options.graphics ?? true
  const ready = await run.check(id + (graphics ? '-graphics' : '-browser'), async () => {
    if (!existsSync(type.executablePath()) && engine !== 'chromium')
      return { status: 'incomplete', detail: 'Install the pinned ' + engine + ' browser' }
    try {
      const browser = await type.launch({
        args: graphics && engine === 'chromium' ? ['--enable-unsafe-swiftshader'] : [],
        env: { ...process.env, ...env },
      })
      try {
        const version = browser.version()
        run.report.environment[engine] = version
        if (!graphics) return pass(version)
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
        detail:
          (graphics
            ? 'Test browser could not start or probe WebGL. '
            : 'Test browser could not start. ') + String(error).slice(0, 350),
      }
    }
  })
  if (!ready) return
  const file = join(run.dir, id + '.json')
  await run.command(
    id,
    [
      resolve('node_modules/.bin/playwright'),
      'test',
      '--config',
      options.config,
      '--reporter=list,json',
      '--output=' + join(run.dir, id, 'results'),
    ],
    {
      env: {
        ...options.env,
        ...env,
        EMBER_ENGINE: engine,
        PLAYWRIGHT_JSON_OUTPUT_FILE: file,
        PLAYWRIGHT_JSON_ONLY_FAILURES: undefined,
        PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: join(run.dir, id, 'last-run.json'),
      },
      inspect(_text, exit) {
        if (!existsSync(file)) return { status: 'incomplete', detail: 'Missing browser report' }
        const result = options.inspect(JSON.parse(readFileSync(file, 'utf8')), engine)
        if (exit !== 0 && result.status === 'pass') throw Error('Unsuccessful browser process')
        return result
      },
    },
  )
}
