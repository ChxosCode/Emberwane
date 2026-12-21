// The bootstrap uses Node built-ins only. All project tools for a release
// are installed and run in the isolated checkout of the requested commit.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { createRun, pass, type Run } from './record.ts'
import { sha256 } from './artifact.ts'

const source = process.cwd()
const modes = [
  'm9',
  'authored',
  'persistence',
  'durability',
  'transfer',
  'integration',
  'assets',
  'production',
  'pages',
  'release',
  'visual',
  'science',
]
const authoredBaseline = '329f9876eb00fc044cb093187fc924fc54ff5aec'
const scenarioBaseline = 'a170c42abff2455e5c80c184271d40e930e778ac'
const previous = '29191c8b6f3d0b169880af71f8a66201d278ece2'
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { ref: { type: 'string' } },
})
const [mode] = positionals
if (
  !mode ||
  !modes.includes(mode) ||
  positionals.length !== 1 ||
  (mode !== 'release' && values.ref !== undefined)
)
  throw Error('Use an unfiltered check command. Only check:release accepts --ref.')
function tool(bin: string, ...args: string[]) {
  return execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}
const revision = (ref: string) =>
  tool('git', 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
async function checkout(run: Run, folder: string, commit: string, name: string) {
  const ok = await run.command(
    name + '-clone',
    ['git', 'clone', '--no-local', '--quiet', '--no-checkout', source, folder],
    { prerequisite: true },
  )
  if (
    !ok ||
    !(await run.command(name + '-checkout', ['git', 'checkout', '--quiet', '--detach', commit], {
      cwd: folder,
      prerequisite: true,
    }))
  )
    return false
  if (
    !(await run.command(name + '-install', ['npm', 'ci', '--no-audit', '--no-fund'], {
      cwd: folder,
      prerequisite: true,
    }))
  )
    return false
  return true
}

async function execute(mode: string) {
  const run = createRun(join(source, 'release-evidence'), mode)
  const { report, dir } = run
  console.log('Evidence: ' + dir)
  let temp: string | undefined
  try {
    const full = mode === 'release'
    const history = mode === 'authored' || mode === 'persistence'
    // A shell's Pages setting must not affect the historical build, fixtures
    // or root release. The Pages check consumes an already built directory.
    if (full || history) process.env.VITE_BASE_PATH = '/'
    const ready = await run.check('environment', () => {
      try {
        report.commit = revision(values.ref ?? 'HEAD')
        report.tree = tool('git', 'rev-parse', report.commit + '^{tree}')
        const env = report.environment
        env.runnerRevision = revision('HEAD')
        env.git = tool('git', '--version')
        env.npm = tool('npm', '--version')
        env.workingTree = tool('git', 'status', '--porcelain') ? 'modified' : 'clean'
        if (mode === 'science' || full) {
          env.python = tool('python3', '--version')
          if (!/^Python 3\.(?:9|[1-9]\d+)\./.test(env.python)) throw Error('Python 3.9+ required')
        }
        if (full && env.workingTree !== 'clean')
          throw Error('Commit or set aside changes before release verification.')
        return pass('Local tools available')
      } catch (e) {
        return { status: 'incomplete', detail: String(e) }
      }
    })
    if (!ready) return
    temp = mkdtempSync(join(tmpdir(), 'emberwane-verify-'))
    if (full) {
      const candidate = join(temp, 'source')
      if (!(await checkout(run, candidate, report.commit!, 'candidate'))) return
      process.chdir(candidate)
    }
    const prerequisites = await run.check('inputs', () => {
      if (full && (revision('HEAD') !== report.commit || tool('git', 'status', '--porcelain')))
        throw Error('Unexpected checkout contents')
      const required = readFileSync('.nvmrc', 'utf8').trim()
      report.lockSHA256 = sha256(readFileSync('package-lock.json'))
      if (process.version !== 'v' + required || !report.environment.npm!.startsWith('11.'))
        return { status: 'incomplete', detail: 'Use Node ' + required + ' and npm 11' }
      if (full && !existsSync('tools/release/suite.ts'))
        return { status: 'incomplete', detail: 'This revision predates candidate verification.' }
      if (!existsSync('node_modules/@playwright/test/package.json'))
        return { status: 'incomplete', detail: 'Install the locked dependencies with npm ci' }
      report.environment.playwright = JSON.parse(
        readFileSync('node_modules/@playwright/test/package.json', 'utf8'),
      ).version
      return pass('Toolchain and lockfile recorded')
    })
    if (!prerequisites) return
    const suite: typeof import('./suite.ts') = await import(
      pathToFileURL(resolve('tools/release/suite.ts')).href
    )
    async function buildPrior() {
      const folder = join(temp!, 'previous')
      const baseline =
        mode === 'authored'
          ? authoredBaseline
          : mode === 'persistence'
            ? scenarioBaseline
            : previous
      const name = mode === 'authored' ? '9C.4' : mode === 'persistence' ? '9B.4' : 'Gold A.3'
      if (
        !(await run.check('history', () => {
          try {
            report.prior = revision(baseline)
            return pass(name + ' · ' + report.prior)
          } catch {
            return {
              status: 'incomplete',
              detail: name + ' revision unavailable in local Git history',
            }
          }
        }))
      )
        return
      if (!(await checkout(run, folder, baseline, 'prior'))) return
      if (
        await run.command('prior-build', ['npm', 'run', 'build'], {
          cwd: folder,
          env: { NODE_ENV: 'production' },
          prerequisite: history,
        })
      )
        return join(folder, 'dist')
    }
    await suite.verifyCandidate(run, buildPrior)
    if (full)
      await run.check('clean-source', () => {
        if (revision('HEAD') !== report.commit || tool('git', 'status', '--porcelain'))
          throw Error('Verification changed the checkout')
        return pass('Candidate commit and checkout unchanged')
      })
  } catch (error) {
    await run.check('verification-error', () => ({ status: 'incomplete', detail: String(error) }))
  } finally {
    await run.check('final-integrity', () => {
      run.verify()
      return report.artifact
        ? pass('Final hashes match the tested distribution')
        : { status: 'not applicable', detail: 'No candidate bound in this run' }
    })
    process.chdir(source)
    if (temp)
      await run.check('cleanup', () => {
        rmSync(temp!, { recursive: true, force: true, maxRetries: 2 })
        return pass('Temporary checkouts retired')
      })
    const result = run.finish()
    if (mode === 'pages' && report.artifact) {
      const summary = [
        '### Emberwane Pages validation',
        '',
        'Commit `' + report.commit + '`',
        '',
        'Artifact SHA-256 `' + report.artifact.digest + '`',
        '',
        result.code === 0 ? 'Tester checks passed.' : 'Tester checks failed. Deployment blocked.',
        ...report.warnings.map((warning) => '- ' + warning),
        '',
      ]
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n')
      // Only the immutable copy that passed the browser and integrity checks
      // may be uploaded. Never rebuild between validation and publication.
      if (result.code === 0 && process.env.GITHUB_OUTPUT)
        appendFileSync(
          process.env.GITHUB_OUTPUT,
          'artifact=' + join(dir, 'artifact', 'dist') + '\n',
        )
    }
    console.log(
      (mode === 'release' ? 'Engineering' : 'Selected checks') +
        ' · ' +
        result.engineering +
        ' | ' +
        result.release +
        ' | exit ' +
        result.code,
    )
    console.log('Report: ' + join(dir, 'summary.md'))
    process.exitCode = result.code
  }
}
await execute(mode)
