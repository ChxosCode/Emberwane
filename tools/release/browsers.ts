import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, firefox, webkit } from '@playwright/test'
import { sha256 } from './artifact.ts'
import { deviceCandidate, engines, engineResult, type Engine } from './deviceCandidate.ts'
import { createRun, pass } from './record.ts'
import { serve } from './server.ts'

const args = process.argv.slice(2)
const run = createRun(resolve('release-evidence'), 'browsers')
console.log('Evidence: ' + run.dir)
const servers: Awaited<ReturnType<typeof serve>>[] = []
const ports: NodeJS.ProcessEnv = {}
let home: string | undefined

async function checkEngine(engine: Engine) {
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
      'playwright.browsers.config.ts',
      '--reporter=list,json',
      '--output=' + join(run.dir, engine, 'results'),
    ],
    {
      env: {
        ...env,
        ...ports,
        EMBER_ENGINE: engine,
        PLAYWRIGHT_JSON_OUTPUT_FILE: file,
        PLAYWRIGHT_JSON_ONLY_FAILURES: undefined,
        PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: join(run.dir, engine, 'last-run.json'),
      },
      inspect(_text, exit) {
        if (!existsSync(file)) return { status: 'incomplete', detail: 'Missing browser report' }
        const result = engineResult(JSON.parse(readFileSync(file, 'utf8')), engine)
        if (exit !== 0 && result.status === 'pass') throw Error('Unsuccessful browser process')
        return result
      },
    },
  )
}

async function main() {
  const git = (...params: string[]) => execFileSync('git', params, { encoding: 'utf8' }).trim()
  const pair = deviceCandidate(args)
  const { report } = run
  report.commit = pair.release.commit
  report.tree = pair.release.tree
  report.lockSHA256 = pair.release.lock
  report.environment.runnerRevision = git('rev-parse', 'HEAD')
  report.environment.workingTree = git('status', '--porcelain') ? 'modified' : 'clean'
  report.environment.playwright = JSON.parse(
    readFileSync('node_modules/@playwright/test/package.json', 'utf8'),
  ).version
  if (
    git('rev-parse', report.commit + '^{tree}') !== report.tree ||
    sha256(readFileSync('package-lock.json')) !== report.lockSHA256
  )
    throw Error('Candidate tree or test toolchain mismatch')
  for (const [name, build] of Object.entries(pair)) {
    const server = await serve(build.root, 0, build.base, build.inventory.digest)
    servers.push(server)
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing local address')
    ports['EMBER_PORT_' + name] = String(address.port)
    await run.check(name + '-candidate', () =>
      pass(build.base + ' · ' + build.id + ' · SHA-256 ' + build.inventory.digest),
    )
  }
  for (const engine of engines) await checkEngine(engine)
  await run.check('final-integrity', () => {
    const current = deviceCandidate(args)
    for (const name of ['release', 'pages'] as const)
      if (
        current[name].inventory.digest !== pair[name].inventory.digest ||
        current[name].commit !== report.commit
      )
        throw Error('Changed ' + name + ' build during verification')
    return pass('Both inventories still match their verified builds')
  })
}

try {
  await main()
} catch (error) {
  await run.check('browser-error', () => {
    throw error
  })
} finally {
  await run.check('cleanup', async () => {
    await Promise.all(
      servers.map((server) => new Promise<void>((done) => server.close(() => done()))),
    )
    if (home) rmSync(home, { recursive: true, maxRetries: 3 })
    return pass('Local servers stopped and temporary profiles retired')
  })
  const result = run.finish()
  console.log('Browser verification · ' + result.engineering + ' · ' + join(run.dir, 'summary.md'))
  process.exitCode = result.code
}
