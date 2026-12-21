import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { afterEach, expect, it } from 'vitest'
import manifest from '../../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { sha256 } from './artifact.ts'
import { engines } from './deviceCandidate.ts'
import { inspectJourneys, verifyJourneys, type Journey } from './persistenceResults.ts'
import { createRun, pass } from './record.ts'

const folders: string[] = []
function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'emberwane-persistence-'))
  folders.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

it('requires all exchange, fixture, upgrade and integrity stages before qualifying a candidate', async () => {
  const run = createRun(scratch(), 'persistence')
  await run.check('build', () => pass('Built'))
  expect(run.finish().code).toBe(3)
  for (const id of [
    'export-webkit',
    'open-firefox',
    'exchange',
    'measurements',
    'prior-build',
    'journey-chromium',
    'journeys',
    'storage',
    'replay',
    'persistence-integrity',
  ])
    expect(run.report.steps.at(-1)?.detail).toContain(id)
})

it('requires an actual relaunch, one run per case and the selected engine', () => {
  const annotation = (type: string, data: unknown) => ({ type, description: JSON.stringify(data) })
  const spec = (file: string, title: string, annotations: ReturnType<typeof annotation>[]) => ({
    file,
    title,
    tests: [
      {
        projectName: 'webkit',
        status: 'expected',
        expectedStatus: 'passed',
        annotations: [annotation('resize-events', 0), ...annotations],
        results: [{ status: 'passed' }],
      },
    ],
  })
  const view = { width: 1280, height: 800 }
  const visits = annotation('browser-launches', [view, view])
  const specs = [
    spec('recipient.spec.ts', 'Recipient restart', [visits, annotation('workspace-evidence', {})]),
    spec('recipient.spec.ts', 'Aurora recipient restart', [
      visits,
      annotation('workspace-evidence', {}),
    ]),
    spec('rejection.spec.ts', 'Rejected files preserve local work', [
      annotation('persistence-recovery', {}),
    ]),
  ]
  const report = {
    config: { rootDir: resolve('e2e-persistence'), forbidOnly: true, argv: [] },
    suites: [{ specs }],
    stats: { expected: specs.length, skipped: 0 },
    errors: [],
  } as unknown as JSONReport
  expect(inspectJourneys(report, 'webkit', []).status).toBe('pass')
  expect(() => inspectJourneys(report, 'firefox', [])).toThrow()
  visits.description = JSON.stringify([view])
  expect(() => inspectJourneys(report, 'webkit', [])).toThrow(/launch count/)
  specs.push(specs[0]!)
  report.stats.expected++
  expect(() => inspectJourneys(report, 'webkit', [])).toThrow(/every persistence journey/)
})

function sample() {
  const dir = scratch()
  mkdirSync(join(dir, 'files'))
  mkdirSync(join(dir, 'exchange'))
  const write = (name: string, data: string) => {
    writeFileSync(join(dir, name), data)
    return sha256(data)
  }
  const event = manifest.guidedObservations.events.find((entry) => entry.shower.startsWith('PER.'))!
  const inputSHA256 = write('files/PER-empirical.emberwane.json', 'source')
  const auroraInput = write('files/Aurora-pair.emberwane.json', 'combined')
  const reading = {
    Entry: event.id,
    'Flight model': 'Experiment',
    'Captured UTC': '2026-08-13 08:18:22.244 UTC',
    'Emitted optical power': '17000 W',
    'Received magnitude': '-2.92 mag',
    Height: '82 km',
    'Air-relative speed': '58 km/s',
  }
  const sample = { before: reading, after: { ...reading }, openingUtc: event.watchStartUtc }
  const combined = {
    ...reading,
    Entry: 'authored:companion',
    'Captured UTC': '2026-12-14 08:01:27.820 UTC',
    Aurora: 'Creative placement',
    'Authored meteors': '2 in this sky',
    'Applied result': 'Private preview · Thermal trial',
  }
  const rows: Journey[] = []
  for (const engine of engines) {
    const outputSHA256 = write('exchange/' + engine + '-variation.emberwane.json', 'variation')
    rows.push(
      {
        engine,
        title: 'Recipient restart',
        restarts: 1,
        evidence: { ...sample, inputSHA256, outputSHA256, massMg: 710 },
      },
      {
        engine,
        title: 'Aurora recipient restart',
        restarts: 1,
        evidence: {
          openingUtc: '2026-12-14T08:01:24.000Z',
          before: combined,
          after: { ...combined },
          inputSHA256: auroraInput,
          outputSHA256: write('exchange/' + engine + '-aurora.emberwane.json', 'aurora'),
          massMg: 710,
          version: 4,
        },
      },
      {
        engine,
        title: 'Rejected files preserve local work',
        restarts: 0,
        evidence: {
          rejections: [
            'syntax',
            'size',
            'encoding',
            'duplicate',
            'private',
            'file-version',
            'scenario-version',
            'revision',
            'aurora-revision',
            'aurora-anchor',
            'duplicate-event',
          ],
          protectedStores: 3,
          opened: 'PER',
        },
      },
    )
  }
  function add(title: Journey['title'], restarts: number, evidence: Journey['evidence']) {
    rows.push({ engine: 'chromium', title, restarts, evidence })
    return evidence
  }
  add('Origin isolation', 2, {
    originalOrigin: 'http://127.0.0.1:1111',
    secondOrigin: 'http://127.0.0.1:2222',
    emptyOnArrival: true,
    originalIntact: true,
    transferredSHA256: write('exchange/origin-transfer.emberwane.json', 'winter'),
  })
  add('Activation cancellation and retry', 0, {
    staleReadIgnored: true,
    canceled: true,
    failed: true,
    retried: true,
    protectedStores: 3,
    opened: 'PER',
  })
  add('Temporary opening without storage', 0, { denied: true, opened: 'PER' })
  const historical = add('Upgrade from 9B.4', 3, {
    ...sample,
    oldBundle: 'old',
    newBundle: 'new',
    historicalSHA256: write('exchange/historical.emberwane.json', 'archive'),
    savedSeed: 37,
    workingSeed: manifest.guidedObservations.seed,
    draft: '-1',
    updatedMassMg: 710,
  })
  return { dir, rows, historical, read: () => verifyJourneys(rows, dir, 'old', 'new') }
}

it('checks every recipient, the historical client identity, private study and saved file bytes', () => {
  const { dir, rows, historical, read } = sample()
  expect(read()).toEqual({ journeys: 13, restarts: 11, rejected: 33 })
  historical.newBundle = 'old'
  expect(read).toThrow()
  historical.newBundle = 'new'
  historical.after = { Entry: 'different' }
  expect(read).toThrow(/Experiment changed/)
  historical.after = historical.before
  writeFileSync(join(dir, 'exchange/firefox-variation.emberwane.json'), 'changed')
  expect(read).toThrow()
  rows.pop()
  expect(read).toThrow(/Missing persistence evidence/)
})

it('requires a restarted private aurora checkpoint and matching variation in every engine', () => {
  const { dir, rows, read } = sample()
  const target = rows.find((r) => r.engine === 'webkit' && r.title === 'Aurora recipient restart')!
  target.restarts = 0
  expect(read).toThrow(/Wrong restart count/)
  target.restarts = 1
  target.evidence.version = 3
  expect(read).toThrow(/v4 private checkpoint/)
  target.evidence.version = 4
  writeFileSync(join(dir, 'exchange/webkit-aurora.emberwane.json'), 'changed')
  expect(read).toThrow()
})
