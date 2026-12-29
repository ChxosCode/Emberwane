// Local historical qualification. The product never imports a fixture,
// study plugin, automation endpoint or benchmark counter from this module.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { cpSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { createInterface } from 'node:readline'
import { runnerImport } from 'vite'
import { inventory, checkDistribution } from '../../release/artifact.ts'
import { checkEngines } from '../../release/browserEngine.ts'
import { createRun, pass, save, type Outcome } from '../../release/record.ts'
import { browserResult, readTests } from '../../release/selection.ts'
import { serve } from '../../release/server.ts'
import { assessment } from './fPerformance.ts'
import { replay } from './fReplay.ts'
import { timingReport } from './fReport.ts'

const { values } = parseArgs({
  options: {
    science: { type: 'boolean' },
    integration: { type: 'boolean' },
    visual: { type: 'boolean' },
    performance: { type: 'boolean' },
    'evidence-root': { type: 'string' },
    'baseline-dist': { type: 'string' },
    measured: { type: 'string' },
  },
})
const all = !(values.science || values.integration || values.visual || values.performance)
const timing = all || values.performance
assert(!values.measured || timing, '--measured requires a performance assessment')
assert(
  !values['baseline-dist'] || (timing && !values.measured),
  'Specify a baseline only when measuring',
)
const run = createRun(resolve(values['evidence-root'] ?? 'release-evidence'), 'comets')
const dir = run.dir
const artifact = join(dir, 'artifact')
const root = join(artifact, 'dist')
const script = (name: string) => resolve('tools/visual/comets', name + '.ts')
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const review = (detail: string, data?: unknown): Outcome => ({
  status: 'review required',
  detail,
  data,
})
console.log('Evidence', dir)

// Vite's SSR runner defaults NODE_ENV to development when loading TypeScript
// fixtures. Do not leak that mode into the candidate, study or baseline builds.
async function isolated<T>(readFixture: () => Promise<T>) {
  const initial = process.env.NODE_ENV
  try {
    return await readFixture()
  } finally {
    if (initial === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = initial
  }
}

async function science() {
  await run.check('science', async () => {
    const { module } = await isolated(() =>
      runnerImport<typeof import('./fScience')>('./tools/visual/comets/fScience.ts', {
        configFile: false,
      }),
    )
    const record = module.qualifyScience()
    save(dir, 'science.json', JSON.stringify(record, null, 2))
    assert(record.comets.length === 3 && record.limits.headArcsec === 60)
    const detail = 'See [historical results](science.json).'
    return record.status === 'review'
      ? review(record.review.join(' ') + ' ' + detail)
      : pass(detail)
  })
}

async function production() {
  const env = {
    NODE_ENV: undefined,
    VITE_BASE_PATH: '/',
    EMBER_UNIT_REPORT: join(dir, 'tests.json'),
    EMBER_LICENSE_AUDIT_DIR: join(dir, 'licenses'),
  }
  if (!(await run.command('build', ['npm', 'run', all ? 'check' : 'build'], { env }))) return false
  if (all) await run.check('unit-selection', () => readTests(env.EMBER_UNIT_REPORT, 'unit'))
  return run.check('distribution', () => {
    const files = inventory('dist')
    checkDistribution('dist', files)
    mkdirSync(artifact)
    cpSync('dist', root, { recursive: true, errorOnExist: true, force: false })
    save(artifact, 'files.json', JSON.stringify(files, null, 2))
    run.bind(root, files)
    run.verify()
    return pass(files.files.length + ' files · verified root build')
  })
}

async function visuals(url: URL) {
  // The Vite study is a temporary compiled snapshot with its own process.
  // Only the production server above hosts the visitor build.
  const child = spawn(process.execPath, [script('serve'), '--port', '0'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const closed = once(child, 'close')
  const timer = setTimeout(() => child.kill(), 90000)
  try {
    let study: string | undefined
    for await (const line of createInterface({ input: child.stdout })) {
      study = line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
      if (study) break
    }
    clearTimeout(timer)
    assert(study, 'No study server available')
    const out = join(dir, 'visual')
    await run.command(
      'visual',
      [process.execPath, script('fVisual'), '--url', url.href, '--study', study, '--out', out],
      {
        inspect(_, exit) {
          assert.equal(exit, 0, 'The visual comparison failed. See visual.log.')
          const data = read(join(out, 'visual.json'))
          assert(
            data.completed &&
              data.records.length === 20 &&
              data.sequences.length === 2 &&
              !data.faults.length,
          )
          assert(data.sequences.every((s: { frames: unknown[] }) => s.frames.length === 31))
          assert(
            data.movies.length === 2 &&
              data.movies.every((m: { sourcePairs: number }) => m.sourcePairs === 31),
          )
          return pass(
            '[Offline field book](visual/Comets.html) · 20 views, 62 sequence frames. [Twilight](visual/N3-N4.webm), [Setting](visual/M3-M4.webm) and [measurements](visual/visual.json).',
          )
        },
      },
    )
  } finally {
    clearTimeout(timer)
    if (child.exitCode === null) child.kill()
    await closed
  }
}

async function comparison() {
  const server = await serve(root, 0, '/', run.report.artifact!.digest)
  try {
    const addr = server.address()
    assert(addr && typeof addr !== 'string')
    const url = new URL('http://127.0.0.1:' + addr.port + '/')
    if (all || values.integration) {
      await checkEngines(run, {
        config: 'playwright.comets.config.ts',
        env: { EMBER_COMET_PORT: String(addr.port) },
        inspect(json, engine) {
          const result = browserResult(json, ['comets.spec.ts'], engine)
          assert.equal(json.stats.expected, 7, 'Incomplete production journeys')
          return result
        },
      })
      await run.check('replay', async () => {
        const pairs = await isolated(() => replay(url, join(dir, 'replay')))
        assert.equal(pairs.length, 6)
        return pass(
          'Three 48-hour replays and three superseded seeks matched [direct and rewound frames](replay/replay.json). Checked all six catalog edges.',
        )
      })
    }
    if (all || values.visual) await visuals(url)
  } finally {
    server.close()
  }
}

async function measure() {
  const path = join(dir, 'performance')
  if (values.measured) {
    // An isolated soak may run before the other stages. Never substitute
    // older figures or a different application build for the current one.
    if (
      !(await run.check('import-timing', () => {
        const source = resolve(values.measured!)
        const device = read(join(source, 'device.json'))
        assert.equal(device.artifact, run.report.artifact!.digest, 'Measured bytes differ')
        assert.equal(device.platform, process.platform)
        cpSync(source, path, {
          recursive: true,
          errorOnExist: true,
          force: false,
          filter: (name) =>
            name === source || (name.endsWith('.json') && !name.endsWith('/performance.json')),
        })
        return pass('Re-evaluating raw measurements from ' + source, device)
      }))
    )
      return
  } else {
    const baseline = values['baseline-dist']
    if (
      !(await run.command('measure-performance', [
        process.execPath,
        script('fPerformance'),
        '--out',
        path,
        ...(baseline ? ['--baseline-dist', resolve(baseline)] : []),
      ]))
    )
      return
  }
  await run.check('performance', () => {
    assert.equal(read(join(path, 'device.json')).artifact, run.report.artifact!.digest)
    const report = assessment(path)
    save(path, 'performance.json', JSON.stringify(report, null, 2))
    save(path, 'performance.md', timingReport(report))
    const text =
      '[Production measurements](performance/performance.md) · 20 minutes, 1 minute paused, 20 visits and matching startup checks.'
    return report.flags.length ? review(text + ' Review ' + report.flags.join(', ')) : pass(text)
  })
}

try {
  run.report.warnings.push(
    'Local assessment only. Native Safari, physical phones, battery and hosted checks remain open.',
  )
  if (!all)
    run.report.warnings.push('Focused selection. Omitted groups are unverified by this run.')
  if (
    !(await run.check('inputs', () => {
      run.report.commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
      const dirty = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()
      if (dirty)
        run.report.warnings.push(
          'Working tree includes local edits. Use the artifact digest to identify measured bytes.',
        )
      return pass('Working tree at ' + run.report.commit, { dirty: !!dirty })
    }))
  )
    throw Error('Cannot identify local source')
  if (all || values.science) await science()
  if ((all || values.integration || values.visual || values.performance) && (await production())) {
    if (all || values.integration || values.visual) await comparison()
    if (timing) await measure()
    await run.check('integrity', () => {
      run.verify()
      return pass('Unchanged candidate')
    })
  }
} catch (error) {
  await run.check('interruption', () => {
    throw error
  })
} finally {
  const outcome = run.finish()
  console.log(outcome.engineering, join(dir, 'summary.md'))
  process.exitCode = outcome.code
}
