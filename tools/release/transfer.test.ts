import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { afterEach, expect, it } from 'vitest'
import { lightingReferences } from '../../e2e/fixtures/lighting'
import { defaultAurora } from '../../src/simulation/aurora/config'
import { sha256 } from './artifact.ts'
import { engines, type Engine } from './deviceCandidate.ts'
import { readings } from './replayCases.ts'
import {
  transferCases,
  transferStages,
  type TransferSample,
  type TransferStage,
} from './transferCases.ts'
import { exchange, inspectTransfer } from './transfer.ts'
import { createRun, pass } from './record.ts'

function combinedSky() {
  const original = lightingReferences.D02()
  return {
    ...original,
    formatVersion: 3,
    opening: { ...original.opening, time: { kind: 'relative', offsetMs: 4000 } },
    aurora: {
      ...defaultAurora(),
      enabled: true,
      seed: 150,
      placement: { kind: 'creative', anchor: original.sky.site, bearingDeg: 0, distanceKm: 122 },
    },
  }
}

const dirs: string[] = []
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'emberwane-file-'))
  dirs.push(dir)
  const files = join(dir, 'files')
  mkdirSync(files)
  const samples = new Map<string, TransferSample>()
  function report(engine: Engine, stage: TransferStage) {
    const specs = transferCases(engine, stage).map((c) => {
      const bytes = Buffer.from(
        c.version === 3
          ? JSON.stringify({
              type: 'emberwane-scenario',
              fileVersion: 3,
              title: c.title,
              scenario: combinedSky(),
            })
          : c.authored
            ? JSON.stringify({
                fileVersion: 4,
                title: c.title,
                scenario: {
                  formatVersion: 4,
                  sky: { atmosphere: 2 },
                  meteors: [
                    { id: 'authored:a', source: { id: c.entry }, experiment: { massMg: 316 } },
                    { id: 'authored:b' },
                  ],
                },
              })
            : c.title,
      )
      if (c.action === 'export') writeFileSync(join(files, c.file), bytes)
      const sample: TransferSample = {
        sha256: sha256(bytes),
        bytes: bytes.length,
        openingUtc: c.openingUtc,
        view: c.view,
        peakUtc: c.peakUtc,
        readings: {
          ...Object.fromEntries(readings.map((key) => [key, '1'])),
          'Simulated outcome': 'Seen',
          Entry: c.authored ? 'authored:a' : c.entry,
          'Flight model': c.authored ? 'Experiment' : c.model,
          Landscape: c.landscapeId,
        },
      }
      if (c.version === 3) {
        Object.assign(sample.readings, {
          Entry: 'authored:primary',
          'Authored meteors': '2 in this sky',
          Aurora: 'Creative placement',
          'Emitted optical power': '11.44 MW',
          'Received magnitude': '−8.91 mag',
        })
        sample.companion = {
          ...sample.readings,
          Entry: 'authored:companion',
          'Received magnitude': '−9.33 mag',
          'Simulated outcome': 'Outside field',
        }
      }
      return {
        title: c.test,
        file: 'transfer.spec.ts',
        tests: [
          {
            projectName: engine,
            status: 'expected',
            expectedStatus: 'passed',
            results: [{ status: 'passed' }],
            annotations: [
              { type: 'resize-events', description: '0' },
              { type: 'scenario-transfer', description: JSON.stringify(sample) },
            ],
          },
        ],
      }
    })
    return {
      config: { rootDir: resolve('e2e-transfer'), forbidOnly: true, argv: [] },
      suites: [{ specs }],
      stats: { expected: specs.length, skipped: 0, unexpected: 0, flaky: 0 },
      errors: [],
    } as unknown as JSONReport
  }
  return { dir, files, samples, report }
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

it('retains eight plain and three authored downloads, plus all directed pairs for the combined v3 sky', () => {
  const files = engines.flatMap((engine) => transferCases(engine, 'export').map((c) => c.file))
  expect(new Set(files).size).toBe(14)
  for (const engine of engines) {
    const cases = transferCases(engine, 'open')
    for (const version of [2, 3])
      expect(cases.filter((c) => c.version === version).map((c) => c.producer)).toEqual(engines)
    expect(
      cases.filter((c) => !c.authored && c.producer === 'chromium').map((c) => c.title),
    ).toEqual([
      'GEM empirical',
      'GEM classical',
      'GEM thermal',
      'PER empirical',
      'PER classical',
      'PER thermal',
    ])
    for (const sender of engines) {
      if (sender === engine) continue
      expect(cases.some((c) => c.producer === sender)).toBe(true)
    }
    for (const c of cases) expect(files).toContain(c.file)
  }
})

it('matches each download to its recipients and rejects a different scientific result', () => {
  const { dir, files, samples, report } = setup()
  for (const stage of transferStages)
    for (const engine of engines)
      expect(inspectTransfer(report(engine, stage), engine, stage, files, samples).status).toBe(
        'pass',
      )
  expect(exchange(dir, samples).detail).toContain('14 exports · 40 matching imports')
  samples.get('webkit open GEM empirical firefox')!.readings.Height = 'different'
  expect(() => exchange(dir, samples)).toThrow(/Unmatched transfer/)
  samples.delete('webkit open GEM empirical firefox')
  expect(() => exchange(dir, samples)).toThrow(/Unmatched transfer/)
})

it('requires measurements of both authored events in each aurora report', () => {
  const { files, samples, report } = setup()
  const value = report('chromium', 'export')
  const spec = value.suites[0]!.specs.find((s) => s.title === 'export Aurora pair')!
  const annotation = spec.tests[0]!.annotations[1]!
  const data: TransferSample = JSON.parse(annotation.description!)
  data.companion!.Entry = data.readings.Entry!
  annotation.description = JSON.stringify(data)
  expect(() => inspectTransfer(value, 'chromium', 'export', files, samples)).toThrow(
    /authored:companion/,
  )
  delete data.companion
  annotation.description = JSON.stringify(data)
  expect(() => inspectTransfer(value, 'chromium', 'export', files, samples)).toThrow(
    /Missing second meteor/,
  )
})

it('rejects substituted bytes, missing readings and a duplicated case', () => {
  const { files, samples, report } = setup()
  const value = report('chromium', 'export')
  const specs = value.suites[0]!.specs
  const sample = specs[0]!.tests[0]!.annotations[1]!
  const content = JSON.parse(sample.description!)
  delete content.readings.Height
  sample.description = JSON.stringify(content)
  expect(() => inspectTransfer(value, 'chromium', 'export', files, samples)).toThrow(
    /Missing Height/,
  )
  writeFileSync(join(files, 'GEM-empirical.emberwane.json'), 'gem empirical')
  expect(() => inspectTransfer(value, 'chromium', 'export', files, samples)).toThrow(
    /Changed download/,
  )
  specs[1] = specs[0]!
  expect(() => inspectTransfer(value, 'chromium', 'export', files, samples)).toThrow(
    /each transfer case/,
  )
})

it('requires complete transfer, source and packaged integrity stages', async () => {
  const run = createRun(setup().dir, 'transfer')
  await run.check('build', () => pass('Ready'))
  expect(run.finish().code).toBe(3)
  expect(run.report.steps.at(-1)?.detail).toContain('source-integrity')
  expect(run.report.steps.at(-1)?.detail).toContain('exchange')
})
