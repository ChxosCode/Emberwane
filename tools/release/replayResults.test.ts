import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { afterEach, expect, it } from 'vitest'
import { guidedObservations } from '../../docs/gold/pre-gold/manifest.json'
import { engines, type Engine } from './deviceCandidate.ts'
import { casesFor, readings } from './replayCases.ts'
import {
  compareReplay,
  replayBrowser,
  replayUnits,
  requiredUnits,
  type ReplayRow,
} from './replayResults.ts'
import { createRun, pass } from './record.ts'

const folders: string[] = []
function folder() {
  const dir = mkdtempSync(join(tmpdir(), 'emberwane-replay-test-'))
  folders.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function report(engine: Engine) {
  const specs = casesFor(engine).map(({ title, model, shower }) => {
    const ref = guidedObservations.events.find((e) => e.shower.startsWith(shower + '.'))!
    const fields = {
      ...Object.fromEntries(readings.map((key) => [key, 'sample'])),
      Entry: ref.id,
      'Flight model': model,
    }
    const peakUtc = ref.peakUtc[model]
    const end = new Date(Date.parse(peakUtc) + 1500).toISOString()
    const sample = {
      id: ref.id,
      peakUtc,
      core: 3,
      passed: end,
      watched: end,
      direct: fields,
      recovered: fields,
      samePixels: true,
    }
    const attachments = [
      {
        name: 'measurements',
        contentType: 'application/json',
        body: Buffer.from(JSON.stringify(sample)).toString('base64'),
      },
      ...['direct', 'recovered'].map((name) => ({ name, contentType: 'image/png', body: 'cG5n' })),
    ]
    return {
      title,
      file: 'replay.spec.ts',
      tests: [
        {
          projectName: engine,
          status: 'expected',
          expectedStatus: 'passed',
          annotations: [{ type: 'resize-events', description: '0' }],
          results: [{ status: 'passed', attachments }],
        },
      ],
    }
  })
  return {
    config: { rootDir: resolve('e2e-replay'), forbidOnly: true, argv: [] },
    suites: [{ specs }],
    stats: { expected: specs.length, skipped: 0, unexpected: 0, flaky: 0 },
    errors: [],
  } as unknown as JSONReport
}

it('requires the six Chromium cases and three cases per other engine with agreeing readings', () => {
  const rows: ReplayRow[] = []
  for (const engine of engines)
    expect(replayBrowser(report(engine), engine, folder(), rows).status).toBe('pass')
  expect(rows).toHaveLength(12)
  expect(rows.filter((r) => r.engine === 'chromium')).toHaveLength(6)
  for (const engine of ['firefox', 'webkit'])
    expect(
      rows
        .filter((r) => r.engine === engine)
        .map((r) => r.title)
        .sort(),
    ).toEqual(['GEM empirical', 'GEM thermal', 'PER empirical'])
  expect(compareReplay(rows).status).toBe('pass')
  expect(compareReplay(rows.slice(1)).status).toBe('incomplete')
  rows.at(-1)!.recovered.Height = 'different height'
  expect(() => compareReplay(rows)).toThrow(/differs/)
})

it('does not accept a missing, substituted, skipped or duplicated journey', () => {
  for (const change of ['missing', 'wrong engine', 'skipped', 'duplicate']) {
    const value = report('firefox')
    const specs = value.suites[0]!.specs
    const first = specs[0]!
    if (change === 'missing') specs.pop()
    if (change === 'wrong engine') first.tests[0]!.projectName = 'chromium'
    if (change === 'skipped') first.tests[0]!.status = 'skipped'
    if (change === 'duplicate') specs[1] = first
    expect(replayBrowser(value, 'firefox', folder(), []).status).toBe('incomplete')
  }
})

it('requires both sky captures and rejects a changed image or a retried result', () => {
  const value = report('webkit')
  const results = value.suites[0]!.specs[0]!.tests[0]!.results
  const shots = results[0]!.attachments
  const original = shots.pop()!
  expect(replayBrowser(value, 'webkit', folder(), []).status).toBe('incomplete')
  shots.push({ ...original, body: 'b3RoZXI=' })
  expect(() => replayBrowser(value, 'webkit', folder(), [])).toThrow(/unequal/)
  results.push(results[0]!)
  expect(() => replayBrowser(value, 'webkit', folder(), [])).toThrow(/retried/)
})

it('rejects unit case substitution even when all suites have the right counts', () => {
  const testResults = Object.entries(requiredUnits).map(([name, titles]) => ({
    name: resolve(name),
    assertionResults: titles.map((title) => ({ title, status: 'passed' })),
  }))
  const count = testResults.flatMap((file) => file.assertionResults).length
  const all = { testResults, numTotalTests: count, numPassedTests: count, success: true }
  expect(replayUnits(all).status).toBe('pass')
  testResults[0]!.assertionResults[1]!.title = 'other case'
  expect(replayUnits(all).status).toBe('incomplete')
})

it('leaves an interrupted replay incomplete even after a successful stage', async () => {
  const run = createRun(folder(), 'replay')
  await run.check('science', () => pass('done'))
  expect(run.finish().code).toBe(3)
  expect(run.report.steps.at(-1)?.detail).toContain('webkit')
})
