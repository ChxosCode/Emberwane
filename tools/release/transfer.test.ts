import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { afterEach, expect, it } from 'vitest'
import { sha256 } from './artifact.ts'
import { engines, type Engine } from './deviceCandidate.ts'
import { readings } from './replayCases.ts'
import { transferCases, type TransferSample } from './transferCases.ts'
import { exchange, inspectTransfer } from './transfer.ts'
import { createRun, pass } from './record.ts'

const dirs: string[] = []
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'emberwane-file-'))
  dirs.push(dir)
  const files = join(dir, 'files')
  mkdirSync(files)
  const samples = new Map<string, TransferSample>()
  function report(engine: Engine) {
    const specs = transferCases(engine).map((c) => {
      const bytes = Buffer.from(c.title)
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
          Entry: c.entry,
          'Flight model': c.model,
          Landscape: c.landscapeId,
        },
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

it('matches six producer files to twelve independent recipients and rejects a different scientific result', () => {
  const { dir, files, samples, report } = setup()
  for (const engine of engines)
    expect(inspectTransfer(report(engine), engine, files, samples).status).toBe('pass')
  expect(exchange(dir, samples).detail).toContain('6 exports · 12 matching imports')
  samples.get('webkit open PER empirical')!.readings.Height = 'different'
  expect(() => exchange(dir, samples)).toThrow(/Unmatched transfer/)
  samples.delete('webkit open PER empirical')
  expect(() => exchange(dir, samples)).toThrow(/Unmatched transfer/)
})

it('rejects substituted bytes, missing readings and a duplicated case', () => {
  const { files, samples, report } = setup()
  const value = report('chromium')
  const specs = value.suites[0]!.specs
  const sample = specs[0]!.tests[0]!.annotations[1]!
  const content = JSON.parse(sample.description!)
  delete content.readings.Height
  sample.description = JSON.stringify(content)
  expect(() => inspectTransfer(value, 'chromium', files, samples)).toThrow(/Missing Height/)
  writeFileSync(join(files, 'GEM-empirical.emberwane.json'), 'gem empirical')
  expect(() => inspectTransfer(value, 'chromium', files, samples)).toThrow(/Changed download/)
  specs[1] = specs[0]!
  expect(() => inspectTransfer(value, 'chromium', files, samples)).toThrow(/each transfer case/)
})

it('requires complete transfer, source and packaged integrity stages', async () => {
  const run = createRun(setup().dir, 'transfer')
  await run.check('build', () => pass('Ready'))
  expect(run.finish().code).toBe(3)
  expect(run.report.steps.at(-1)?.detail).toContain('source-integrity')
  expect(run.report.steps.at(-1)?.detail).toContain('exchange')
})
