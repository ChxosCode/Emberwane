import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { JSONReport, JSONReportSuite } from '@playwright/test/reporter'
import { checkEngines } from './browserEngine.ts'
import { engines, type Engine } from './deviceCandidate.ts'
import { sources } from './fixture.ts'
import { pass, save, type Run } from './record.ts'
import { browserResult } from './selection.ts'
import { serve } from './server.ts'
import { assessM9 } from './performance/m9.ts'

export { sources }
const config = 'playwright.m9.config.ts'
const cases = [
  'The opening curtain reappears after turning away and seeking',
  'Compose and share twin Geminids while preserving a private study',
  'Authored identities survive a new seed, shower and observation start',
  'Winter’s Last Light keeps its opening through touch and rotation',
  'Off-camera twins under curtains · open-prairie',
  'Off-camera twins under curtains · mountain-valley',
  'A faint crossing separates simulated light from tint and quality',
  'Bright sky, keyboard preview and a rejected import preserve the original',
]
const workloads = ['Switch and dismiss', 'Overlap and stress', 'Sustained AF02', 'Sustained AF12']

function tests(suites: JSONReportSuite[]): JSONReportSuite['specs'] {
  return suites.flatMap((s) => [...s.specs, ...tests(s.suites ?? [])])
}
export function inspectM9(report: JSONReport, engine: Engine, timing = false) {
  assert.equal(report.config.rootDir, resolve('e2e-m9'))
  const result = browserResult(
    report,
    timing ? ['timing.spec.ts'] : ['journey.spec.ts', 'combined.spec.ts'],
    engine,
  )
  assert.equal(result.status, 'pass', result.detail)
  const specs = tests(report.suites)
  assert.deepEqual(
    specs.map((s) => s.title).sort(),
    [...(timing ? workloads : cases)].sort(),
    'Missing or repeated M9 journey',
  )
  for (const spec of specs) {
    assert.equal(spec.tests.length, 1)
    assert.equal(spec.tests[0]!.projectName, engine)
  }
  return result
}

// Mean absolute tile difference relative to the reference signal. Compare
// emitted structure in a clear control pair, never full RGB frames between GPUs.
export function curtainDifference(reference: number[], other: number[]) {
  for (const field of [reference, other]) {
    assert(field.length === 96 && field.every((x) => Number.isFinite(x) && x >= 0 && x <= 255))
    assert(Math.max(...field) > 5, 'No measurable curtain')
  }
  return (
    reference.reduce((sum, n, i) => sum + Math.abs(n - other[i]!), 0) /
    reference.reduce((a, b) => a + b)
  )
}

function observations(report: JSONReport) {
  const notes = tests(report.suites).flatMap((spec) => spec.tests[0]!.annotations)
  const values = (type: string) =>
    notes.filter((a) => a.type === type).map((a) => JSON.parse(a.description!))
  const contrast = values('contrast')
  assert.equal(contrast.length, 1)
  assert.equal(contrast[0].length, 5)
  const illumination = values('illumination')
  assert.deepEqual(illumination.map((row) => row.landscapeId).sort(), [
    'mountain-valley',
    'open-prairie',
  ])
  const curtain = values('curtain')
  assert.equal(curtain.length, 1)
  return { contrast: contrast[0], illumination, tiles: curtain[0] as number[] }
}

export async function verifyM9(run: Run, dist: string) {
  const { report, dir } = run
  const server = await serve(dist, 0, '/', report.artifact!.digest)
  try {
    const addr = server.address()
    assert(addr && typeof addr !== 'string')
    const env = { EMBER_M9_PORT: String(addr.port) }
    const results = new Map<Engine, ReturnType<typeof observations>>()
    await checkEngines(run, {
      config,
      stage: 'combined',
      env: { ...env, EMBER_M9_TIMING: undefined },
      inspect(report, engine) {
        const result = inspectM9(report, engine)
        results.set(engine, observations(report))
        return result
      },
    })
    const ok = await run.check('combined-parity', () => {
      assert.equal(results.size, engines.length, 'Missing engine')
      // Compare readings across engines. Each engine checks its own image
      // against a control and the exact recovered frame, never a different GPU.
      const reference = results.get('chromium')!
      for (const engine of engines) {
        const sample = results.get(engine)!
        assert.deepEqual(sample.contrast, reference.contrast)
        const difference = curtainDifference(reference.tiles, sample.tiles)
        assert(difference <= 0.15, engine + ' broad curtain difference ' + difference)
      }
      save(dir, 'combined.json', JSON.stringify(Object.fromEntries(results), null, 2) + '\n')
      return pass('Three engines · matched detection readings and six combined lighting replays')
    })
    if (!ok) return

    const folder = join(dir, 'samples')
    mkdirSync(folder)
    const output = join(dir, 'timing.json')
    const measured = await run.command(
      'timing',
      [
        resolve('node_modules/.bin/playwright'),
        'test',
        '--config',
        config,
        '--reporter=list,json',
        '--output=' + join(dir, 'timing', 'results'),
      ],
      {
        env: {
          ...env,
          EMBER_ENGINE: 'chromium',
          EMBER_M9_TIMING: folder,
          PLAYWRIGHT_JSON_OUTPUT_FILE: output,
          PLAYWRIGHT_JSON_ONLY_FAILURES: undefined,
          PLAYWRIGHT_LAST_RUN_OUTPUT_FILE: join(dir, 'timing', 'last-run.json'),
        },
        inspect(_, exit) {
          if (!existsSync(output))
            return { status: 'incomplete', detail: 'Missing M9 timing report' }
          assert.equal(exit, 0, 'Unsuccessful desktop timing run')
          return inspectM9(JSON.parse(readFileSync(output, 'utf8')), 'chromium', true)
        },
      },
    )
    if (measured) await run.check('m9-performance', () => assessM9(dir))
  } finally {
    server.close()
    await run.check('source-integrity', () => {
      assert.equal(sources('m9'), report.environment.sourceSHA256)
      assert.equal(
        execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
        report.commit,
      )
      return pass('M9 candidate and measurement inputs unchanged')
    })
  }
}
