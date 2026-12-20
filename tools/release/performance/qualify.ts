import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { chromium, expect, type Browser } from '@playwright/test'
import { sha256, unchanged } from '../artifact.ts'
import { deviceCandidate } from '../deviceCandidate.ts'
import { createRun, pass, save, type Run } from '../record.ts'
import { serve } from '../server.ts'
import { visit } from './capture.ts'
import { summarized, validateReading, type Reading } from './metrics.ts'
import { budgets, continuous } from './qualification.ts'
import { recovery } from './recovery.ts'
import { report as performanceReport, type Measurements } from './report.ts'

const args = process.argv.slice(2)
const run = createRun(resolve('release-evidence'), 'qualification')
const { dir, report } = run
const git = (...params: string[]) => execFileSync('git', params, { encoding: 'utf8' }).trim()
const json = (file: string, value: unknown) =>
  save(dir, file, JSON.stringify(value, null, 2) + '\n')
type Manifest = Run['report'] & { engineering: string; code: number }

function candidate() {
  if (args.length !== 3)
    throw Error(
      'Use npm run check:performance -- <release> <pages> <performance> with three evidence directories',
    )
  const pair = deviceCandidate(args.slice(0, 2))
  const { release } = pair
  const folder = resolve(args[2]!)
  const read = (path: string) => readFileSync(join(folder, path), 'utf8')
  const meta: Manifest = JSON.parse(read('manifest.json'))
  assert(
    meta.schema === 1 &&
      meta.mode === 'performance' &&
      meta.id === basename(folder) &&
      meta.finishedUtc &&
      meta.engineering === 'pass' &&
      meta.code === 0 &&
      meta.environment.workingTree === 'clean',
    'Expected completed, clean performance evidence',
  )
  assert(
    meta.commit === release.commit &&
      meta.tree === release.tree &&
      meta.lockSHA256 === release.lock &&
      git('rev-parse', release.commit + '^{tree}') === release.tree &&
      sha256(readFileSync('package-lock.json')) === release.lock,
    'Performance and release revisions, trees and lockfiles must match',
  )
  const { digest, bytes, files } = release.inventory
  assert.deepEqual(
    meta.artifact,
    { digest, bytes, count: files.length },
    'Performance build differs from release',
  )
  assert.deepEqual(JSON.parse(read('artifact/files.json')), release.inventory)
  unchanged(join(folder, 'artifact/dist'), release.inventory)
  const root: Manifest = JSON.parse(readFileSync(join(args[0]!, 'manifest.json'), 'utf8'))
  for (const [manifest, ids] of [
    [
      root,
      [
        'integration',
        'science-python',
        'materials',
        'visual-comparison',
        'upgrade',
        'runtime',
        'numerical',
        'fragmentation',
        'perception',
      ],
    ],
    [
      meta,
      [
        'startup',
        'flight',
        'late-survey',
        'openings',
        'observation',
        'constrained-opening',
        'landscape-switches',
        'accelerated',
        'workspaces',
        'soak',
      ],
    ],
  ] as const)
    for (const id of ids)
      assert(
        manifest.steps.some((s) => s.id === id && s.status === 'pass'),
        'Missing evidence for ' + id,
      )
  const samples = read('measurements.json')
  const data: Measurements = JSON.parse(samples)
  assert.deepEqual(data.config, JSON.parse(meta.environment.options!))
  assert(
    read('performance.md') === performanceReport(data, 'pass'),
    'Raw measurements disagree with the benchmark report',
  )
  return { pair, id: meta.id, checksum: sha256(samples), data }
}

async function perseids(browser: Browser, url: string) {
  const minutes: Reading[] = []
  await visit(browser, url, 2, async (page, device, read) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Explore').click()
    await button('Watch Perseids').click()
    await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
      'datetime',
      /^2026-08-13T08:18:1[5-9]/,
    )
    await expect(page.getByLabel('Playback speed')).toHaveValue('1')
    await page.locator('canvas[data-milky-way="ready"]').waitFor()
    await read('setup')
    for (let i = 1; i <= 5; i++) {
      await page.waitForTimeout(60000)
      const row = await read('P15 Perseids minute ' + i)
      minutes.push(row)
      json('perseids.json', { device, minutes })
      validateReading(row)
      console.log(row.name, summarized(row).frames.perSecond.toFixed(2) + '/s')
    }
    await button('Pause').click()
    await expect(button('Play')).toBeVisible()
    await page.waitForTimeout(1000)
    await read('settle')
    await page.waitForTimeout(60000)
    const idle = await read('P16 Settled pause · Perseids')
    json('perseids.json', { device, minutes, idle })
    validateReading(idle)
  })
  const result = continuous(minutes)
  return {
    ...result,
    detail:
      'Five minutes at 1×, ' + result.detail + '. No draws or UTC advance in one minute paused.',
  }
}

async function main() {
  const { pair, id, checksum, data } = candidate()
  const { release, pages } = pair
  report.commit = release.commit
  report.tree = release.tree
  report.lockSHA256 = release.lock
  report.environment.runnerRevision = git('rev-parse', 'HEAD')
  report.environment.workingTree = git('status', '--porcelain') ? 'modified' : 'clean'
  const signals = budgets(data)
  await run.check('evidence', () =>
    pass([release.id, pages.id, id].join(' · '), {
      checksum,
      root: release.inventory.digest,
      pages: pages.inventory.digest,
    }),
  )
  for (const [name, outcome] of Object.entries(signals)) await run.check(name, () => outcome)
  const server = await serve(release.root, 0, release.base, release.inventory.digest)
  try {
    const address = server.address()
    assert(address && typeof address !== 'string')
    const url = 'http://127.0.0.1:' + address.port + '/'
    const browser = await chromium.launch({
      args: [
        '--enable-gpu',
        ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
      ],
    })
    try {
      report.environment.chromium = browser.version()
      await run.check('erosion-seeks-recovery', async () => {
        const result = await recovery(browser, url)
        json('recovery.json', result)
        const { utcMs, waitsMs } = summarized(result.playback)
        return pass('Thermal erosion, four paused seeks and graphics recovery preserved the sky', {
          utcMs,
          waitsMs,
          seekMs: result.seekMs,
          restoreMs: result.restoreMs,
        })
      })
      await run.check('perseids', () => perseids(browser, url))
    } finally {
      await browser.close()
    }
  } finally {
    await new Promise<void>((done) => server.close(() => done()))
  }
  await run.check('final-integrity', () => {
    const current = candidate()
    assert.deepEqual(current.pair, pair)
    assert.equal(current.id, id)
    assert.equal(current.checksum, checksum)
    return pass('All three distributions and benchmark samples unchanged')
  })
}
console.log('Evidence:', dir)
try {
  await main()
} catch (error) {
  await run.check('qualification-error', () => {
    throw error
  })
} finally {
  const result = run.finish()
  console.log('Desktop qualification · ' + result.engineering + ' · ' + join(dir, 'summary.md'))
  process.exitCode = result.code
}
