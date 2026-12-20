import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { sha256 } from './artifact.ts'
import { checkEngine } from './browserEngine.ts'
import { engines } from './deviceCandidate.ts'
import { createRun, pass, save } from './record.ts'
import {
  compareReplay,
  replayBrowser,
  replayTable,
  replayUnits,
  requiredUnits,
  type ReplayRow,
} from './replayResults.ts'

const run = createRun(resolve('release-evidence'), 'replay')
const { dir, report } = run
console.log('Evidence:', dir)
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const rows: ReplayRow[] = []
let server: ViteDevServer | undefined
let cacheDir: string | undefined

// A development fixture exercises the actual Vue instance. Hash the source
// it serves, including new files while working on an uncommitted change.
function sources() {
  const files = git(
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z',
    '--',
    'src',
    'public',
    'e2e-replay',
    'e2e/fixtures',
    'e2e/tools.ts',
    'tools/release',
    'docs/gold/pre-gold/manifest.json',
    'package.json',
    'package-lock.json',
    'vite.config.ts',
    'playwright.replay.config.ts',
    'tsconfig.json',
  )
    .split('\0')
    .filter(Boolean)
    .sort()
  return sha256(JSON.stringify(files.map((file) => [file, sha256(readFileSync(file))])))
}

async function main() {
  const { environment } = report
  if (
    !(await run.check('environment', () => {
      if (process.argv.length !== 2) throw Error('Run npm run check:replay without filters')
      report.commit = git('rev-parse', 'HEAD')
      report.tree = git('rev-parse', 'HEAD^{tree}')
      report.lockSHA256 = sha256(readFileSync('package-lock.json'))
      environment.workingTree = git('status', '--porcelain') ? 'modified' : 'clean'
      environment.playwright = JSON.parse(
        readFileSync('node_modules/@playwright/test/package.json', 'utf8'),
      ).version
      environment.sourceSHA256 = sources()
      return pass('Tested sources · ' + environment.workingTree + ' · ' + environment.sourceSHA256)
    }))
  )
    return
  const units = join(dir, 'science.json')
  await run.command(
    'science',
    [resolve('node_modules/.bin/vitest'), 'run', ...Object.keys(requiredUnits)],
    {
      env: { EMBER_UNIT_REPORT: units },
      inspect(_, exit) {
        if (!existsSync(units)) return { status: 'incomplete', detail: 'Missing Vitest report' }
        const result = replayUnits(JSON.parse(readFileSync(units, 'utf8')))
        if (exit !== 0 && result.status === 'pass') throw Error('Unsuccessful Vitest process')
        return result
      },
    },
  )
  // The packaged browser suite intentionally has no development hooks. Give
  // this fixture its own port and Vite cache, even when npm run dev is running.
  let port: number | undefined
  if (
    !(await run.check('fixture', async () => {
      const cache = resolve('node_modules/.cache')
      mkdirSync(cache, { recursive: true })
      cacheDir = mkdtempSync(join(cache, 'emberwane-replay-'))
      server = await createServer({
        base: '/',
        cacheDir,
        server: {
          host: '127.0.0.1',
          port: 0,
          strictPort: true,
          open: false,
          hmr: false,
          watch: null,
        },
        optimizeDeps: { entries: ['e2e/fixtures/scenario.html'] },
        logLevel: 'error',
      })
      await server.listen()
      const address = server.httpServer?.address()
      if (!address || typeof address === 'string') throw Error('Expected a loopback server')
      port = address.port
      return pass('Isolated Vite scenario fixture on local port ' + port)
    }))
  )
    return
  for (const engine of engines) {
    await checkEngine(run, engine, {
      config: 'playwright.replay.config.ts',
      env: { EMBER_REPLAY_PORT: String(port) },
      inspect: (value, name) => replayBrowser(value, name, dir, rows),
    })
  }
  await run.check('parity', () => compareReplay(rows))
  await run.check('source-integrity', () => {
    if (git('rev-parse', 'HEAD') !== report.commit || sources() !== environment.sourceSHA256)
      throw Error('Revision or replay inputs changed during the run')
    return pass('Revision and replay inputs unchanged')
  })
}
try {
  await main()
} catch (error) {
  await run.check('runner', () => {
    throw error
  })
} finally {
  await run.check('cleanup', async () => {
    await server?.close()
    if (cacheDir) rmSync(cacheDir, { recursive: true, maxRetries: 3 })
    return pass('Fixture stopped and temporary cache retired')
  })
  save(dir, 'measurements.json', JSON.stringify(rows, null, 2) + '\n')
  save(dir, 'replay.md', replayTable(rows))
  const result = run.finish()
  console.log('Replay · ' + result.engineering + ' · ' + join(dir, 'summary.md'))
  process.exitCode = result.code
}
