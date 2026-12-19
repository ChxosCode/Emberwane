import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { arch, cpus, platform, release } from 'node:os'
import { chromium, type Browser } from '@playwright/test'
import { preview } from 'vite'
import { checkDistribution, inventory, sha256 } from '../artifact.ts'
import { createRun, pass, save } from '../record.ts'
import { journey, opening, sustained, visit } from './capture.ts'
import { checkSequence, options } from './metrics.ts'
import { startup } from './startup.ts'
import { flight } from './flight.ts'
import { lateSurvey } from './lateSurvey.ts'
import { workspaces } from './workspaces.ts'
import { observation } from './observation.ts'
import { gpuSample } from './gpu.ts'
import { switches } from './switches.ts'
import { lowRadiant } from './lowRadiant.ts'
import { report, type Measurements } from './report.ts'

const config = options(process.argv.slice(2))
const run = createRun(resolve('release-evidence'), 'performance')
const results: Measurements = {
  config,
  startup: [],
  flights: [],
  switches: [],
  openings: [],
  readings: [],
  gpuMs: [],
}
const { dir } = run
console.log('Evidence:', dir)
function persist() {
  save(dir, 'measurements.json', JSON.stringify(results, null, 2) + '\n')
}
function selected(group: string) {
  return config.only === 'all' || config.only === group
}
async function measure(browser: Browser, url: string) {
  const loading = config.only === 'loading'
  const fixed = config.only === 'tiers'
  if (selected('startup') || loading || fixed)
    await run.check('startup', async () => {
      await startup(
        browser,
        url,
        config.repeats,
        (s) => {
          results.startup.push(s)
          console.log(s.phase, s.profile, s.mbps + ' Mbps', Math.round(s.usableMs) + ' ms')
          persist()
        },
        fixed,
      )
      if (results.startup.length !== config.repeats * 8) throw Error('Incomplete startup pairs')
      return pass(results.startup.length + ' cold and warm openings')
    })
  if (selected('flight') || loading)
    await run.check('flight', async () => {
      await flight(browser, url, config.repeats, (s) => {
        results.flights.push(s)
        console.log(s.route, s.visit, Math.round(s.readyMs) + ' ms')
        persist()
      })
      if (results.flights.length !== config.repeats * 4) throw Error('Incomplete Flight visits')
      return pass(results.flights.length + ' guided and live inspections')
    })
  if (selected('sky') || loading)
    await run.check('late-survey', async () => {
      results.lateSurvey = await lateSurvey(browser, url)
      persist()
      return pass('Untouched opening across a late survey at 4 Mbps')
    })
  const record: Parameters<typeof journey>[2] = (reading, device) => {
    console.log(reading.name, Math.round(reading.raw.end - reading.raw.start) + ' ms')
    results.readings.push({ reading, device })
    persist()
  }
  async function measured(
    phase: 'observation' | 'workspaces' | 'soak' | 'speed',
    action: () => Promise<void>,
  ) {
    const first = results.readings.length
    await action()
    checkSequence(
      results.readings.slice(first).map((r) => r.reading.name),
      phase,
      config,
    )
  }
  if (selected('sky')) {
    await run.check('openings', async () => {
      for (let i = 0; i < config.repeats; i++) {
        for (const dpr of i % 2 === 0 ? [1, 2] : [2, 1]) {
          const result = await opening(browser, url, dpr)
          results.openings.push(result)
          persist()
          console.log(
            'Opening',
            i + 1,
            'DPR',
            dpr,
            result.windows.peak.draws,
            'draws during crossing',
          )
        }
      }
      return pass('Ordinary UI and flights enabled at both densities')
    })
    await run.check('observation', async () => {
      await measured('observation', () => journey(browser, url, record, observation))
      return pass('Perseids, fast navigation, camera, guides, Moon and lifecycle')
    })
    await run.check('gpu', async () => {
      await visit(browser, url, 2, async (page) => {
        await page.locator('canvas[data-milky-way="ready"]').waitFor()
        results.gpuMs = await gpuSample(page)
      })
      return results.gpuMs.length
        ? pass(results.gpuMs.length + ' isolated catalog frame queries')
        : {
            status: 'not applicable',
            detail: 'No usable GPU timer results. Leave GPU time unmeasured.',
          }
    })
  }
  if (selected('pacing')) {
    await run.check('constrained-opening', async () => {
      for (let i = 0; i < config.repeats; i++) {
        results.openings.push(await opening(browser, url, 2, true))
        persist()
      }
      return pass(config.repeats + ' touch viewport openings under 4× CPU slowdown')
    })
    await run.check('landscape-switches', async () => {
      await switches(browser, url, config.cycles, (row) => {
        results.switches.push(row)
        console.log(row.scene, row.tier, Math.round(row.firstDraw) + ' ms to draw')
        persist()
      })
      if (results.switches.length !== 4 * config.cycles) throw Error('Missing landscape switches')
      return pass(config.cycles + ' round trips at both resolutions')
    })
    await run.check('accelerated', async () => {
      for (let i = 0; i < config.repeats; i++)
        await measured('speed', () => journey(browser, url, record, lowRadiant))
      return pass(config.repeats + ' low-radiant visits including speed transitions and pause')
    })
  }
  if (selected('workspaces'))
    await run.check('workspaces', async () => {
      await measured('workspaces', () =>
        journey(browser, url, record, (page, sample) => workspaces(page, config.cycles, sample)),
      )
      return pass(config.cycles + ' landscape and scientific round trips')
    })
  if (selected('soak'))
    await run.check('soak', async () => {
      await measured('soak', () => sustained(browser, url, config.minutes, record))
      return pass(config.minutes + ' wall-clock minutes at 1× and a settled pause')
    })
}
async function main() {
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  run.report.commit = git('rev-parse', 'HEAD')
  run.report.tree = git('rev-parse', 'HEAD^{tree}')
  run.report.lockSHA256 = sha256(readFileSync('package-lock.json'))
  Object.assign(run.report.environment, {
    system: [platform(), release(), arch()].join(' '),
    cpu: cpus()[0]?.model ?? 'unknown',
    workingTree: git('status', '--porcelain') ? 'modified' : 'clean',
    options: JSON.stringify(config),
    playwright: JSON.parse(readFileSync('node_modules/@playwright/test/package.json', 'utf8'))
      .version,
  })
  const folder = join(dir, 'artifact')
  const root = join(folder, 'dist')
  mkdirSync(folder)
  const files = inventory('dist')
  checkDistribution('dist', files)
  cpSync('dist', root, { recursive: true, errorOnExist: true, force: false })
  run.bind(root, files)
  save(folder, 'files.json', JSON.stringify(files, null, 2) + '\n')
  run.verify()
  // A fixed, synthetic cache policy allows paired cold and warm visits.
  // The normal no-store release server and the Pages site are unaffected.
  const server = await preview({
    configFile: false,
    build: { outDir: root },
    preview: {
      host: '127.0.0.1',
      port: 0,
      headers: { 'Cache-Control': 'public, max-age=3600' },
    },
  })
  try {
    const address = server.httpServer.address()
    if (!address || typeof address === 'string') throw Error('Expected loopback preview')
    const browser = await chromium.launch({
      args: [
        '--enable-gpu',
        ...(platform() === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
      ],
    })
    try {
      run.report.environment.chromium = browser.version()
      await measure(browser, 'http://127.0.0.1:' + address.port + '/')
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
  run.verify()
}
try {
  await main()
} catch (error) {
  await run.check('runner', () => {
    throw error
  })
} finally {
  persist()
  const outcome = run.finish()
  save(dir, 'performance.md', report(results, outcome.engineering))
  console.log('Assessment · ' + outcome.engineering + ' · ' + join(dir, 'performance.md'))
  process.exitCode = outcome.code
}
