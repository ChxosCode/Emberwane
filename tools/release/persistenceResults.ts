import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import manifest from '../../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { sha256 } from './artifact.ts'
import { engines, type Engine } from './deviceCandidate.ts'
import { browserResult } from './selection.ts'

const rejections = [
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
]
const cases = {
  'Recipient restart': { file: 'recipient', launches: 2, all: true },
  'Aurora recipient restart': { file: 'recipient', launches: 2, all: true },
  'Origin isolation': { file: 'recipient', launches: 3, all: false },
  'Upgrade from 9B.4': { file: 'upgrade', launches: 4, all: false },
  'Rejected files preserve local work': { file: 'rejection', launches: 0, all: true },
  'Activation cancellation and retry': { file: 'rejection', launches: 0, all: false },
  'Temporary opening without storage': { file: 'rejection', launches: 0, all: false },
} as const
type Title = keyof typeof cases
export interface Journey {
  engine: Engine
  title: Title
  restarts: number
  evidence: Record<string, unknown>
}

const expectedFor = (engine: Engine) =>
  (Object.keys(cases) as Title[]).filter((title) => engine === 'chromium' || cases[title].all)

export function inspectJourneys(report: JSONReport, engine: Engine, rows: Journey[]) {
  assert.equal(
    report.config.rootDir,
    resolve('e2e-persistence'),
    'Unexpected persistence directory',
  )
  const expected = expectedFor(engine)
  const files = [...new Set(expected.map((title) => cases[title].file + '.spec.ts'))]
  const outcome = browserResult(report, files, 'journey-' + engine)
  if (outcome.status !== 'pass') return outcome
  const tests = report.suites.flatMap((s) =>
    s.specs.flatMap((spec) => spec.tests.map((test) => ({ spec, test }))),
  )
  assert.deepEqual(
    tests.map(({ spec }) => spec.title).sort(),
    [...expected].sort(),
    'Expected every persistence journey once in ' + engine,
  )
  for (const title of expected) {
    const { spec, test } = tests.find((t) => t.spec.title === title)!
    const { file, launches } = cases[title]
    assert.equal(spec.file, file + '.spec.ts')
    assert.equal(test.projectName, engine)
    function read(type: string) {
      const entries = test.annotations.filter((a) => a.type === type)
      assert(
        entries.length === 1 && entries[0]?.description,
        'Missing or duplicate ' + type + ' for ' + title,
      )
      return JSON.parse(entries[0].description)
    }
    if (launches) {
      const visits = read('browser-launches')
      assert(
        Array.isArray(visits) &&
          visits.length === launches &&
          visits.every((v) => v.width > 0 && v.height > 0),
        'Wrong launch count for ' + title,
      )
    }
    const evidence = read(launches ? 'workspace-evidence' : 'persistence-recovery')
    assert(evidence && typeof evidence === 'object' && !Array.isArray(evidence))
    rows.push({ engine, title, restarts: Math.max(0, launches - 1), evidence })
  }
  return outcome
}

export function verifyJourneys(rows: Journey[], dir: string, prior: string, candidate: string) {
  const expected = engines.flatMap((engine) =>
    expectedFor(engine).map((title) => engine + ' ' + title),
  )
  assert.deepEqual(
    rows.map((r) => r.engine + ' ' + r.title).sort(),
    expected.sort(),
    'Missing persistence evidence',
  )
  const digest = (file: string) => sha256(readFileSync(join(dir, 'exchange', file)))
  const { events, seed } = manifest.guidedObservations
  const entry = events.find((e) => e.shower.startsWith('PER.'))!
  let restarts = 0
  for (const { engine, title, restarts: count, evidence: data } of rows) {
    assert.equal(count, Math.max(0, cases[title].launches - 1), 'Wrong restart count')
    restarts += count
    const mixed = title === 'Aurora recipient restart'
    if (mixed || title === 'Recipient restart' || title === 'Upgrade from 9B.4') {
      const sample = data.before as Record<string, string>
      assert.equal(data.openingUtc, mixed ? '2026-12-14T08:01:24.000Z' : entry.watchStartUtc)
      assert.equal(sample.Entry, mixed ? 'authored:companion' : entry.id)
      if (mixed) {
        assert.equal(data.version, 4, 'Missing v4 private checkpoint')
        assert.equal(sample['Authored meteors'], '2 in this sky')
        assert.match(sample.Aurora ?? '', /^Creative placement/)
        assert.equal(sample['Applied result'], 'Private preview · Thermal trial')
        assert.equal(sample['Captured UTC'], '2026-12-14 08:01:27.820 UTC')
      }
      assert.equal(sample['Flight model'], 'Experiment')
      assert.match(sample['Captured UTC'] ?? '', /\d{2}:\d{2}:\d{2}\.\d{3} UTC$/)
      for (const key of [
        'Emitted optical power',
        'Received magnitude',
        'Height',
        'Air-relative speed',
      ])
        assert.match(sample[key] ?? '', /\d/, 'Missing ' + key)
      assert.deepEqual(data.after, sample, 'Experiment changed after relaunch in ' + engine)
    }
    switch (title) {
      case 'Recipient restart':
      case 'Aurora recipient restart': {
        const file = mixed ? 'Aurora-pair.emberwane.json' : 'PER-empirical.emberwane.json'
        const input = sha256(readFileSync(join(dir, 'files', file)))
        const reference = rows.find(
          (row) => row.title === title && row.engine === 'chromium',
        )!.evidence
        assert.equal(data.inputSHA256, input)
        assert.equal(
          data.outputSHA256,
          digest(engine + (mixed ? '-aurora.emberwane.json' : '-variation.emberwane.json')),
        )
        assert.notEqual(data.inputSHA256, data.outputSHA256)
        assert.equal(data.massMg, 710)
        assert.deepEqual(
          data,
          reference,
          'Different recipient measurements or variation in ' + engine,
        )
        break
      }
      case 'Origin isolation':
        assert.equal(data.emptyOnArrival, true)
        assert.equal(data.originalIntact, true)
        assert.equal(data.transferredSHA256, digest('origin-transfer.emberwane.json'))
        for (const origin of [data.originalOrigin, data.secondOrigin])
          assert.match(String(origin), /^http:\/\/127\.0\.0\.1:\d+$/)
        assert.notEqual(data.originalOrigin, data.secondOrigin)
        break
      case 'Upgrade from 9B.4':
        assert.notEqual(prior, candidate)
        assert.equal(data.oldBundle, prior)
        assert.equal(data.newBundle, candidate)
        assert.equal(data.historicalSHA256, digest('historical.emberwane.json'))
        assert.equal(data.savedSeed, 37)
        assert.equal(data.workingSeed, seed)
        assert.equal(data.draft, '-1')
        assert.equal(data.updatedMassMg, 710)
        break
      case 'Rejected files preserve local work':
        assert.deepEqual(data, { rejections, protectedStores: 3, opened: 'PER' })
        break
      case 'Activation cancellation and retry':
        assert.deepEqual(data, {
          staleReadIgnored: true,
          canceled: true,
          failed: true,
          retried: true,
          protectedStores: 3,
          opened: 'PER',
        })
        break
      case 'Temporary opening without storage':
        assert.deepEqual(data, { denied: true, opened: 'PER' })
        break
    }
  }
  return { journeys: rows.length, restarts, rejected: rejections.length * engines.length }
}
