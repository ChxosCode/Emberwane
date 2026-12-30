import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { inventory, checkDistribution, unchanged, type Inventory } from './artifact.ts'
import { checkGuides, checkDocumentation } from './guides.ts'
import { compareVisual } from './visual.ts'
import { pass, save, type Run, type Outcome } from './record.ts'
import { readTests } from './selection.ts'
import { reportDurability } from './durability.ts'
import { verifyServed } from './server.ts'

const npm = (script: string, ...args: string[]) => [
  'npm',
  'run',
  script,
  ...(args.length ? ['--', ...args] : []),
]
const bin = (name: string) => resolve('node_modules/.bin', name)
function tasks(run: Run) {
  const { dir, report, command, check } = run
  async function browser(
    suite: 'integration' | 'production' | 'upgrade' | 'pages' | 'durability',
    env: NodeJS.ProcessEnv = {},
  ) {
    const file = join(dir, suite + '.json')
    const config =
      suite === 'integration' ? 'playwright.config.ts' : 'playwright.' + suite + '.config.ts'
    const args = [
      bin('playwright'),
      'test',
      '--config',
      config,
      '--workers=' + (suite === 'integration' ? 3 : 1),
      '--retries=0',
      '--reporter=list,json',
      '--output=' + join(dir, suite, 'results'),
    ]
    return command(suite, args, {
      env: {
        ...env,
        PLAYWRIGHT_JSON_OUTPUT_FILE: file,
        PLAYWRIGHT_JSON_ONLY_FAILURES: undefined,
        PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: join(dir, suite, 'last-run.json'),
      },
      inspect(text, exit) {
        // The hosted runner is ephemeral. Keep the test names, timings and
        // Playwright failure details in its log, outside the published files.
        if (suite === 'pages' && process.env.GITHUB_ACTIONS)
          console.log(
            text
              .trim()
              .split('\n')
              .slice(-160)
              .map((line) => 'Pages | ' + line)
              .join('\n'),
          )
        if (!existsSync(file))
          return { status: 'incomplete', detail: 'Missing ' + suite + ' test report. See log.' }
        const outcome = readTests(file, suite)
        if (outcome.status === 'fail') return outcome
        if (exit !== 0)
          return {
            status: 'fail',
            detail: 'Browser suite failed. See ' + suite + '.json and artifacts.',
          }
        if (/\[Unhandled error\]/.test(text)) throw Error('Unexpected development server error')
        return outcome
      },
    })
  }
  async function engineering() {
    const file = join(dir, 'unit.json')
    if (
      !(await command('engineering', npm('check'), {
        env: {
          EMBER_UNIT_REPORT: file,
          EMBER_LICENSE_AUDIT_DIR: join(dir, 'licenses'),
          VITEST_MAX_WORKERS: '4',
        },
      }))
    )
      return false
    return check('unit-selection', () => readTests(file, 'unit'))
  }
  async function science() {
    // check:perseids' focused Vitest cases and goldReplay are already in
    // the full unit suite. Only the independent scientific work remains.
    if (report.mode === 'release') {
      await command('activity', ['python3', '-B', 'tools/perseids/bake.py', '--verify'])
      await command('calibration', ['python3', '-B', 'tools/perseids/flights.py', '--verify'])
      await command(
        'science-python',
        ['python3', '-B', '-m', 'unittest', 'discover', '-s', 'tools/perseids'],
        {
          inspect(text, exit) {
            const count = Number(text.match(/Ran (\d+) tests? in/)?.[1])
            if (exit !== 0 || !count || !/^OK$/m.test(text))
              throw Error('Incomplete or failed scientific cases')
            return pass(count + ' Python tests', { tests: count })
          },
        },
      )
    } else {
      await command('perseids', npm('check:perseids'))
      await command('reference', [bin('vitest'), 'run', 'src/observer/goldReplay.test.ts'])
    }
    await command('materials', npm('bench:perseids:materials', '--verify'))
  }
  async function documentation() {
    await check('documentation', () => {
      const result = checkDocumentation()
      return pass(result.links + ' source links, ' + result.anchors + ' anchors', result)
    })
  }
  async function assets() {
    await documentation()
    await command('survey', npm('check:galaxy'))
    await command('panoramas', npm('check:panoramas', '--verify'))
    await command('stellar-shaders', npm('check:stars'))
    await command('survey-shader', npm('check:galaxy-shader'))
  }
  async function visual() {
    const motion = report.mode === 'release'
    const folder = join(dir, 'visual')
    if (
      !(await command(
        'capture',
        npm('baseline', '--profile', 'desktop', '--out', folder, ...(motion ? [] : ['--stills'])),
      ))
    )
      return
    await check('visual-comparison', () => {
      const result = compareVisual(folder, motion)
      return {
        status: result.status,
        data: result,
        detail:
          result.stills +
          ' stills, ' +
          result.skyControls +
          ' controls, ' +
          result.clips.length +
          ' clips. ' +
          [...result.failures, ...result.missing, ...result.review].join(' '),
      }
    })
  }
  return { browser, engineering, science, assets, documentation, visual }
}

export function guideOutcome(data: ReturnType<typeof checkGuides>): Outcome {
  if (!data.issues.length) return pass('All four guides are standalone', data)
  return {
    status: 'fail',
    data,
    detail: data.issues.length + ' guide defects. See guides.json.',
  }
}

async function distribution(run: Run) {
  const { dir, report, check } = run
  const tester = report.mode === 'pages'
  const base = tester ? '/Emberwane/' : '/'
  report.environment.base = base
  const folder = join(dir, 'artifact')
  mkdirSync(folder)
  const dist = join(folder, 'dist')
  let original: Inventory
  let names: Map<string, string>
  const ok = await check('distribution', () => {
    if (!existsSync('dist/index.html'))
      return {
        status: 'incomplete',
        detail: 'Run npm run build before standalone artifact checks.',
      }
    original = inventory('dist')
    names = checkDistribution('dist', original, base)
    cpSync('dist', dist, { recursive: true, errorOnExist: true, force: false })
    unchanged(dist, original)
    run.bind(dist, original)
    save(folder, 'files.json', JSON.stringify(original, null, 2) + '\n')
    return pass(original.files.length + ' reviewed files. SHA-256 ' + original.digest)
  })
  if (!ok) return
  await check('delivery', async () =>
    pass(
      'Local responses, content types, hashes and missing routes verified',
      await verifyServed(dist, original, base),
    ),
  )
  // Root and Pages share a single policy, including links retired in B.5.
  await check('download-links', () => {
    const result = checkGuides(dist, names)
    save(dir, 'guides.json', JSON.stringify(result, null, 2) + '\n')
    return guideOutcome(result)
  })
  return dist
}

async function performanceChecks(run: Run, dist: string) {
  await run.command('cold-start', ['node', 'tools/bench-startup.mjs', dist], {
    inspect(text, exit) {
      if (exit !== 0) throw Error('Cold startup failed')
      const rows = text
        .split('\n')
        .filter((line) => line.startsWith('{'))
        .map((line) => JSON.parse(line))
      if (
        rows.length !== 3 ||
        rows.some(
          (r) =>
            r.survey !== 'ready' ||
            !(r.controlsMs > 0 && r.encodedBytes > 0 && r.settledMs >= r.controlsMs),
        )
      )
        return { status: 'incomplete', detail: 'Missing startup measurement' }
      // A.3 is a historical observation. These deltas are review evidence,
      // not an automatic hardware-independent performance budget.
      const reference = [290, 2234, 2778]
      run.report.warnings.push(
        'Gold C review · startup changes from A.3 in ms (local, 10 Mbps, 4 Mbps) · ' +
          rows.map((row, i) => row.controlsMs - reference[i]!).join(', '),
      )
      return pass(
        'Startup ms (local, 10 Mbps, 4 Mbps) · ' + rows.map((r) => r.controlsMs).join(', '),
        rows,
      )
    },
  })
  await run.command('runtime', npm('bench:runtime', '--cycles=3'), {
    inspect(text, exit) {
      if (exit !== 0) throw Error('Playback or memory assertion failed')
      const rows = text
        .split('\n')
        .filter((line) => line.startsWith('{'))
        .map((line) => JSON.parse(line))
      if (
        rows.length !== 4 ||
        new Set(rows.map((row) => row.shower + '-' + row.structure)).size !== 4 ||
        rows.some((r) => !(r.worker > 0 && r.playback > 0 && r.cycles === 3))
      )
        return { status: 'incomplete', detail: 'Missing working set evidence' }
      return pass(
        'Three visits for each shower and breakup. Peak combined trajectory buffers ' +
          Math.max(...rows.map((r) => r.combined)) +
          ' MiB.',
        rows,
      )
    },
  })
  const benchmark = (label: string) => ({
    inspect(text: string, exit: number | null): Outcome {
      if (exit !== 0) return { status: 'fail', detail: 'Benchmark exited with ' + exit }
      if (!text.includes(label)) return { status: 'incomplete', detail: 'Missing benchmark output' }
      return pass('Measurements recorded in the stage log')
    },
  })
  await run.command(
    'numerical',
    npm(
      'bench:numerical-sky',
      '--perseids',
      '--classical',
      '--minimum=0.2',
      '--seconds=1',
      '--reports',
    ),
    benchmark('Max slice ms'),
  )
  await run.command('fragmentation', npm('bench:fragmentation'), benchmark('Chicago GEM.'))
  await run.command('perception', npm('bench:perception'), benchmark('137 tracks'))
}

export async function verifyCandidate(run: Run, priorBuild: () => Promise<string | undefined>) {
  const { report, check } = run
  const { mode } = report
  const full = mode === 'release'
  const { browser, engineering, science, assets, documentation, visual } = tasks(run)
  if (mode === 'science') return science()
  if (
    !(await check('browser', async () => {
      try {
        const { chromium } = await import('@playwright/test')
        const runtime = await chromium.launch()
        try {
          report.environment.chromium = runtime.version()
          return pass('Chromium ' + runtime.version())
        } finally {
          await runtime.close()
        }
      } catch (e) {
        return {
          status: 'incomplete',
          detail:
            'Install locked Chromium with npx playwright install chromium --only-shell. ' +
            String(e),
        }
      }
    }))
  )
    return
  if (mode === 'integration') {
    await browser('integration')
    return
  }
  if (mode === 'visual') return visual()
  if (full && !(await engineering())) return
  const m9 = mode === 'm9' ? await import('./m9.ts') : undefined
  if (m9) report.environment.sourceSHA256 = m9.sources(mode)
  const authored = mode === 'authored' ? await import('./authored.ts') : undefined
  if (authored) report.environment.sourceSHA256 = authored.sources(mode)
  const persistence = mode === 'persistence'
  const transfer = mode === 'transfer' || persistence ? await import('./transfer.ts') : undefined
  if (transfer) report.environment.sourceSHA256 = transfer.sources('transfer')
  if (persistence) report.environment.persistenceSHA256 = transfer!.sources(mode)
  // Build before the restart and file journeys so standalone qualification cannot
  // silently use a stale dist. The build also runs the full notice audit.
  if (mode === 'durability' || transfer || authored || m9) {
    if (
      !(await run.command('build', npm('build'), {
        env: { VITE_BASE_PATH: '/', NODE_ENV: 'production' },
      }))
    )
      return
  } else if (
    !full &&
    !(await run.command('licenses', [
      process.execPath,
      'tools/generate-license-notices.mjs',
      '--check',
    ]))
  )
    return
  const dist = await distribution(run)
  if (!dist) return
  if (m9) return m9.verifyM9(run, dist)
  if (authored) return authored.verifyAuthored(run, dist, priorBuild)
  const downloads = await transfer?.verifyTransfer(run, dist)
  if (transfer && (!persistence || !downloads || !report.steps.every((s) => s.status === 'pass')))
    return
  if (mode === 'durability' || persistence) {
    if (await browser('durability', { EMBER_DIST: dist })) {
      await check('measurements', () =>
        reportDurability(run.dir, persistence ? 'durability-measurements.json' : undefined),
      )
    }
    if (persistence && downloads) {
      const { verifyPersistence } = await import('./persistence.ts')
      await verifyPersistence(run, dist, priorBuild, downloads)
    }
    return
  }
  if (mode === 'pages') {
    await documentation()
    await browser('pages', { EMBER_DIST: dist })
    return
  }
  if (full) {
    await browser('integration')
    await science()
  }
  if (full || mode === 'assets') await assets()
  if (mode === 'assets') return
  await browser('production', { EMBER_DIST: dist })
  if (full) {
    const prior = await priorBuild()
    if (prior) await browser('upgrade', { EMBER_DIST: dist, EMBER_PRIOR_DIST: prior })
    await visual()
    await performanceChecks(run, dist)
  }
}
