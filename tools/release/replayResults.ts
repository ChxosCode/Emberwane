import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { engines, type Engine } from './deviceCandidate.ts'
import { pass, type Outcome } from './record.ts'
import { casesFor, readings, replayMatrix } from './replayCases.ts'
import { browserResult, unitResult } from './selection.ts'

const guides = ['watch', 'watchPerseids']
export const requiredUnits = {
  'src/scenarios/determinism.test.ts': replayMatrix.map(
    (c) => 'replays ' + c.title + ' across cadence, seek and rewind',
  ),
  'src/scenarios/meteors/identity.test.ts': [
    ...[316, 710].map(
      (mass) =>
        'recovers the 9B.6 ' + mass + ' mg Perseid after rescheduling and a JSON round trip',
    ),
    ...['GEM', 'PER'].map(
      (id) =>
        'preserves the ' +
        id +
        ' realization across copies, worker IDs and independent observer draws',
    ),
    'scores the replacement with the original draw, and an independent copy with its own draw',
    'hides the claimed source outside the new minute, and restores only what the active stream supplies',
    'retains a Perseid in a winter sky with another seed, site, schedule and mass threshold',
    'keeps zero emission intentional without reinstating the generated light',
  ],
  'src/observer/goldReplay.test.ts': guides.map(
    (g) => 'reproduces the pre-Gold ' + g + ' event across eviction, interruption and replay',
  ),
  'src/observer/scenarioReplay.test.ts': [
    ...guides.map(
      (g) => 'recovers the off-camera ' + g + ' crossing by rewinding the activated sky',
    ),
    'replays hidden layers across a shifted start without inheriting the previous timeline',
    'reopening the original sky cannot resurrect a discarded private trial',
  ],
}
const incomplete = (detail: string): Outcome => ({ status: 'incomplete', detail })

type Units = Parameters<typeof unitResult>[0]
export function replayUnits(value: Units) {
  for (const [file, titles] of Object.entries(requiredUnits)) {
    const tests = value.testResults.find((r) => r.name === resolve(file))?.assertionResults
    for (const name of titles) {
      const matches = tests?.filter((t) => 'title' in t && t.title === name)
      if (matches?.length !== 1 || matches[0]?.status === 'pending')
        return incomplete('Missing or duplicated unit case · ' + name)
    }
  }
  return unitResult(value, Object.keys(requiredUnits))
}

interface Measurement {
  id: string
  peakUtc: string
  passed: string
  watched: string
  core: number
  direct: Record<string, string>
  recovered: Record<string, string>
  samePixels: boolean
}
export interface ReplayRow extends Measurement {
  engine: Engine
  title: string
  image: string
}
export function replayBrowser(
  value: JSONReport,
  engine: Engine,
  dir: string,
  rows: ReplayRow[],
): Outcome {
  assert.equal(value.config.rootDir, resolve('e2e-replay'), 'Unexpected replay directory')
  const expected = casesFor(engine)
  const tests = value.suites
    .flatMap((s) => s.specs)
    .flatMap((s) => s.tests.map((t) => ({ title: s.title, test: t })))
  if (value.stats.unexpected || value.stats.flaky || value.errors.length)
    throw Error('Unexpected or flaky replay. See ' + engine + '.json')
  for (const c of expected) {
    const found = tests.filter((t) => t.title === c.title && t.test.projectName === engine)
    if (found.length !== 1 || found[0]?.test.status === 'skipped')
      return incomplete(engine + ' is missing a unique completed ' + c.title + ' replay')
  }
  assert.equal(tests.length, expected.length, 'Unexpected replay selection')
  const result = browserResult(value, ['replay.spec.ts'], engine)
  if (result.status !== 'pass') return result
  const manifest = JSON.parse(
    readFileSync('docs/gold/pre-gold/manifest.json', 'utf8'),
  ) as typeof import('../../docs/gold/pre-gold/manifest.json')
  for (const { title, test } of tests) {
    const c = expected.find((c) => c.title === title)!
    const ref = manifest.guidedObservations.events.find((e) => e.shower.startsWith(c.shower + '.'))!
    const attachments = test.results[0]!.attachments
    const body = (name: string, type: string) =>
      attachments.find((a) => a.name === name && a.contentType === type)?.body
    const raw = body('measurements', 'application/json')
    const direct = body('direct', 'image/png')
    const recovered = body('recovered', 'image/png')
    if (!raw || !direct || !recovered)
      return incomplete('Missing measurements or captures for ' + title)
    const sample: Measurement = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'))
    assert.equal(sample.id, ref.id)
    assert.equal(sample.peakUtc, ref.peakUtc[c.model])
    assert.equal(sample.recovered.Entry, ref.id)
    assert.equal(sample.recovered['Flight model']?.toLowerCase(), c.model)
    for (const field of readings) assert(sample.recovered[field]?.trim(), 'Missing ' + field)
    assert.deepEqual(sample.direct, sample.recovered)
    for (const utc of [sample.passed, sample.watched])
      assert(Date.parse(utc) > Date.parse(sample.peakUtc), 'Incomplete crossing')
    assert(
      sample.core > 0 && sample.samePixels === true && direct === recovered,
      'Missing meteor or unequal sky images',
    )
    const image = engine + '-' + c.shower + '-' + c.model + '.png'
    writeFileSync(join(dir, image), Buffer.from(recovered, 'base64'))
    rows.push({ ...sample, engine, title, image })
  }
  return result
}

// Compare like-for-like readings at the selected peak. Rasterization is
// checked only within the same engine, viewport and rendering settings.
export function compareReplay(rows: ReplayRow[]): Outcome {
  let count = 0
  for (const engine of engines)
    for (const { title } of casesFor(engine)) {
      const found = rows.filter((r) => r.engine === engine && r.title === title)
      if (found.length !== 1)
        return incomplete('Missing or duplicate result · ' + engine + ' ' + title)
      if (engine === 'chromium') continue
      const reference = rows.find((r) => r.engine === 'chromium' && r.title === title)!
      assert.deepEqual(
        found[0]!.recovered,
        reference.recovered,
        engine + ' differs from Chromium for ' + title,
      )
      count++
    }
  return pass(count + ' comparisons with Chromium · same entry and displayed scientific readings')
}

export function replayTable(rows: ReplayRow[]) {
  return [
    '# Live replay measurements',
    '',
    'Read the [execution summary](summary.md) before using these samples. Only verified pairs are shown. Each image links to the recovered peak. Both passes and the scientific readings are in [measurements.json](measurements.json).',
    '',
    'The browser journeys use a 100 mg minimum and the guide’s reference field. The scientific tests also use each shower’s original mass cut. The received magnitude below is at the emission peak. Field chance covers the whole flight.',
    '',
    '| Engine | Case | Peak UTC | Height | Speed | Power | Received | Field chance | Outcome | Sky crop |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(
      ({ engine, title, peakUtc, recovered: r, image }) =>
        '| ' +
        [
          engine,
          title,
          peakUtc,
          r.Height,
          r['Air-relative speed'],
          r['Emitted optical power'],
          r['Received magnitude'],
          r['Reference field chance'],
          r['Simulated outcome'],
          '[Matched](' + image + ')',
        ].join(' | ') +
        ' |',
    ),
    '',
  ].join('\n')
}
