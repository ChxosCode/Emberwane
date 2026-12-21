import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { pass, save } from './record.ts'

// The ordinary browser gate already rejects failed, retried and filtered
// cases. Require each journey and its restart evidence even after test edits.
export const restarts = {
  Observation: 2,
  'Staged settings': 2,
  Flight: 2,
  'Previous experiment': 2,
  'Failed trial': 2,
  'Required solution': 1,
  Train: 2,
  Recovery: 2,
  'Competing studies': 2,
  'Aborted write': 1,
  'Unavailable named work': 2,
  'Unavailable unnamed work': 2,
  'Idle playback': 1,
  'Library growth': 3,
}

interface Viewport {
  width: number
  height: number
}
interface Measurement {
  count: number
  exploreMs: number
  libraryMs: number
  totalCheckpointBytes: number
}

export function durabilityEvidence(report: JSONReport) {
  const tests = report.suites.flatMap((s) =>
    s.specs.flatMap((spec) =>
      spec.tests.map((test) => ({ title: spec.title, annotations: test.annotations })),
    ),
  )
  assert.deepEqual(
    tests.map((t) => t.title).sort(),
    Object.keys(restarts).sort(),
    'Expected every durability case once',
  )
  return Object.entries(restarts).map(([title, count]) => {
    const { annotations } = tests.find((t) => t.title === title)!
    function read(type: string) {
      const matches = annotations.filter((a) => a.type === type)
      assert(
        matches.length === 1 && matches[0]?.description,
        'Missing or duplicate ' + type + ' for ' + title,
      )
      return JSON.parse(matches[0].description)
    }
    const launches: Viewport[] = read('browser-launches')
    assert(
      Array.isArray(launches) &&
        launches.length === count + 1 &&
        launches.every((v) => v.width > 0 && v.height > 0),
      'Unexpected browser launches for ' + title,
    )
    const evidence: Record<string, unknown> = read('workspace-evidence')
    assert(
      evidence &&
        typeof evidence === 'object' &&
        !Array.isArray(evidence) &&
        Object.keys(evidence).length,
      'Missing measurements for ' + title,
    )
    if (['Observation', 'Flight', 'Train', 'Recovery'].includes(title)) {
      assert(
        typeof evidence.checkpointBytes === 'number' && evidence.checkpointBytes > 0,
        'Missing checkpoint size for ' + title,
      )
    }
    // Keep the scientific evidence useful independently of the UI assertions.
    function reading(key: string, fields: string[]) {
      const sample = evidence[key] as Record<string, unknown> | undefined
      for (const field of ['Entry', 'Captured UTC', ...fields]) {
        const value = sample?.[field]
        assert(
          typeof value === 'string' && value.trim(),
          'Missing ' + title + ' ' + key + ' ' + field,
        )
      }
      return sample!
    }
    if (title === 'Observation') {
      const last = reading('witnessed', ['Received magnitude'])
      const peak = reading('peak', ['Received magnitude'])
      assert.notEqual(last.Entry, peak.Entry)
      assert.notEqual(last['Captured UTC'], peak['Captured UTC'])
    }
    if (title === 'Flight') {
      const baseline = reading('before', [
        'Flight model',
        'Emitted optical power',
        'Received magnitude',
        'Simulated outcome',
      ])
      assert.deepEqual(evidence.after, baseline, 'Flight changed after restart')
      assert(
        typeof evidence.savedSeed === 'number' &&
          typeof evidence.workingSeed === 'number' &&
          evidence.savedSeed !== evidence.workingSeed,
        'Expected independent sky seeds',
      )
    }
    if (title === 'Train') {
      for (const key of ['baseline', 'still']) reading(key, ['Received · persistent', 'Mean drift'])
    }
    if (title === 'Recovery') {
      for (const key of ['a', 'b', 'changed'])
        reading(key, ['Observer', 'Sensitivity loss', 'Effective margin'])
    }
    if (title === 'Unavailable named work')
      assert(
        evidence.fault === 'future' &&
          evidence.unrelatedStudies === 1 &&
          evidence.recoveredMg === 710,
        'Missing named recovery evidence',
      )
    if (title === 'Unavailable unnamed work')
      assert(
        evidence.fault === 'damaged' && evidence.liveMg === 420 && evidence.recoveredMg === 880,
        'Missing unnamed recovery evidence',
      )
    if (title === 'Idle playback') {
      assert(
        typeof evidence.transactionMs === 'number' &&
          evidence.transactionMs >= 0 &&
          evidence.passiveSeconds === 62 &&
          evidence.idleWrites === 0 &&
          evidence.pauseWrites === 1,
        'Missing idle playback evidence',
      )
    }
    if (title === 'Library growth') {
      const sizes = evidence.measurements as Measurement[]
      assert.deepEqual(
        sizes.map((m) => m.count),
        [1, 25, 100],
        'Missing library sizes',
      )
      for (const m of sizes) {
        assert(
          m.totalCheckpointBytes > 0 &&
            [m.exploreMs, m.libraryMs].every((n) => Number.isFinite(n) && n >= 0),
          'Missing library measurements',
        )
      }
    }
    return { title, launches, evidence }
  })
}

export function reportDurability(dir: string, measurements = 'measurements.json') {
  const results = durabilityEvidence(JSON.parse(readFileSync(join(dir, 'durability.json'), 'utf8')))
  const count = results.reduce((n, r) => n + r.launches.length - 1, 0)
  const sizes = results.find((r) => r.title === 'Library growth')!.evidence
    .measurements as Measurement[]
  const idle = results.find((r) => r.title === 'Idle playback')!.evidence
  const detail = results.length + ' packaged journeys · ' + count + ' Chromium restarts'
  save(dir, measurements, JSON.stringify(results, null, 2) + '\n')
  save(
    dir,
    'durability.md',
    [
      '# Workspace durability',
      '',
      detail +
        '. Each row uses one disposable profile and the same origin across full browser launches.',
      '',
      'Unavailable work cases change one real autosave before restart. Each checks that keeping it leaves it intact, then discards it through the interface and recovers a fresh Flight edit after the next restart.',
      '',
      '| Journey | Viewports in launch order | Checkpoint bytes |',
      '| --- | --- | ---: |',
      ...results.map(
        (r) =>
          '| ' +
          r.title +
          ' | ' +
          r.launches.map((v) => v.width + ' × ' + v.height).join(' → ') +
          ' | ' +
          (r.evidence.checkpointBytes ?? '—') +
          ' |',
      ),
      '',
      '## Local storage measurements',
      '',
      '| Flight studies | Explore (ms) | My scenarios (ms) | Total checkpoint bytes |',
      '| ---: | ---: | ---: | ---: |',
      ...sizes.map(
        (m) =>
          '| ' + [m.count, m.exploreMs, m.libraryMs, m.totalCheckpointBytes].join(' | ') + ' |',
      ),
      '',
      'First click to enabled actions in the DOM after each restart. Byte counts estimate UTF-8 JSON payloads. Timings describe this run only.',
      '',
      'Observation write took ' +
        idle.transactionMs +
        ' ms from transaction start to completion. The resumed sky made ' +
        idle.idleWrites +
        ' writes during ' +
        idle.passiveSeconds +
        ' seconds of controlled playback and ' +
        idle.pauseWrites +
        ' on pause.',
      '',
      '[Scientific readings and recovery measurements](' +
        measurements +
        ') · [Browser results](durability.json) · [Build and environment](manifest.json)',
      '',
      'Applies to completed writes in this Chromium profile. Mobile layouts use emulated viewports. Forced shutdown, storage eviction and physical devices are outside this check.',
      '',
    ].join('\n'),
  )
  return pass(detail)
}
