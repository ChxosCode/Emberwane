import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { sha256 } from './artifact.ts'
import { pass, type Run } from './record.ts'

interface Fixture {
  entry: 'scenario' | 'storage'
  before?: () => Promise<void>
  tests: (port: string) => Promise<void>
}

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
// Fingerprint the inputs used by each fixture or transfer build, including
// new files while working on an uncommitted change.
export function sources(mode: string) {
  const files = git(
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z',
    '--',
    'src',
    'public',
    ...(mode === 'transfer' || mode === 'persistence' || mode === 'authored' || mode === 'm9'
      ? ['.nvmrc', 'index.html', 'docs/guides']
      : []),
    ...(mode === 'persistence'
      ? [mode, 'transfer', 'durability', 'storage', 'replay']
      : [mode]
    ).flatMap((suite) => ['e2e-' + suite, 'playwright.' + suite + '.config.ts']),
    ...(mode === 'authored' ? ['e2e-durability', 'e2e-persistence'] : []),
    ...(mode === 'm9'
      ? [
          'e2e-authored',
          'e2e-durability',
          'tools/visual/aurora/scenes.ts',
          'tools/visual/aurora/settings.ts',
          'tools/visual/scenes.ts',
        ]
      : []),
    'e2e/fixtures',
    'e2e/tools.ts',
    'tools/release',
    'docs/gold/pre-gold/manifest.json',
    'package.json',
    'package-lock.json',
    'vite.config.ts',
    'tsconfig.json',
  )
    .split('\0')
    .filter(Boolean)
    .sort()
  return sha256(JSON.stringify(files.map((file) => [file, sha256(readFileSync(file))])))
}

export async function runFixture(run: Run, fixture: Fixture) {
  const { report } = run
  const { mode, environment } = report
  // Vite sets NODE_ENV when the caller has not selected a mode. Do not leak
  // development settings into a later build in the same qualification run.
  const nodeEnv = process.env.NODE_ENV
  let server: ViteDevServer | undefined
  let cacheDir: string | undefined
  console.log('Evidence:', run.dir)
  try {
    if (
      !(await run.check('environment', () => {
        report.commit = git('rev-parse', 'HEAD')
        report.tree = git('rev-parse', 'HEAD^{tree}')
        report.lockSHA256 = sha256(readFileSync('package-lock.json'))
        environment.workingTree = git('status', '--porcelain') ? 'modified' : 'clean'
        environment.playwright = JSON.parse(
          readFileSync('node_modules/@playwright/test/package.json', 'utf8'),
        ).version
        environment.sourceSHA256 = sources(mode)
        return pass(
          'Tested sources · ' + environment.workingTree + ' · ' + environment.sourceSHA256,
        )
      }))
    )
      return
    await fixture.before?.()
    // The packaged browser suite intentionally has no development hooks. Give
    // this fixture its own port and Vite cache, even when npm run dev is running.
    let port: number | undefined
    if (
      !(await run.check('fixture', async () => {
        const cache = resolve('node_modules/.cache')
        mkdirSync(cache, { recursive: true })
        cacheDir = mkdtempSync(join(cache, 'emberwane-' + mode + '-'))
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
          optimizeDeps: { entries: ['e2e/fixtures/' + fixture.entry + '.html'] },
          logLevel: 'error',
        })
        await server.listen()
        const address = server.httpServer?.address()
        if (!address || typeof address === 'string') throw Error('Expected a loopback server')
        port = address.port
        return pass('Isolated Vite ' + fixture.entry + ' fixture on local port ' + port)
      }))
    )
      return
    await fixture.tests(String(port))
    await run.check('source-integrity', () => {
      if (git('rev-parse', 'HEAD') !== report.commit || sources(mode) !== environment.sourceSHA256)
        throw Error('Revision or ' + mode + ' inputs changed during the run')
      return pass('Revision and ' + mode + ' inputs unchanged')
    })
  } catch (error) {
    await run.check('runner', () => {
      if (run.interrupted) return { status: 'incomplete', detail: 'Canceled by operator' }
      throw error
    })
  } finally {
    await run.check('cleanup', async () => {
      await server?.close()
      if (cacheDir) rmSync(cacheDir, { recursive: true, maxRetries: 3 })
      return pass('Fixture stopped and temporary cache retired')
    })
    if (nodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = nodeEnv
  }
}
