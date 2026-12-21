import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { sha256 } from './artifact.ts'
import {
  caseIds,
  horizon,
  pins,
  scientificTitles,
  specials,
  views,
  visualTitle,
  targets,
  type Target,
} from './authoredCases.ts'
import { engines, type Engine } from './deviceCandidate.ts'
import { pass, save, type Outcome } from './record.ts'
import { readings } from './replayCases.ts'
import { browserResult, unitResult } from './selection.ts'

export const units = [
  'src/observer/authoredDeterminism.test.ts',
  'src/observer/authoredSky.test.ts',
  'src/observer/authoredReports.test.ts',
  'src/observer/authoredMeteor.test.ts',
  'src/observer/meteorSchedule.test.ts',
  'src/scenarios/authoredFile.test.ts',
  'src/scenarios/meteors/identity.test.ts',
  'src/scenarios/meteors/placement.test.ts',
  'src/scenarios/meteors/validation.test.ts',
  'src/persistence/authored.test.ts',
  'src/observer/skyIntegrity.test.ts',
  'src/observer/useSkyReport.test.ts',
  'src/observer/authoredLighting.test.ts',
  'src/observer/observationFlashes.test.ts',
  'src/renderer/landscape.test.ts',
  'src/simulation/illumination/field.test.ts',
]
const incomplete = (detail: string): Outcome => ({ status: 'incomplete', detail })
const read = (dir: string, name: string) => readFileSync(join(dir, name))

const lightIds = ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08']
const landscapes = ['open-prairie', 'mountain-valley'] as const
const lightingTitle = (landscape: string) => 'D02 lighting · ' + landscape

export function scienceResults(value: Parameters<typeof unitResult>[0], dir: string) {
  const outcome = unitResult(value, units)
  const files = (file: string) =>
    value.testResults.find((r) => r.name === resolve(file))!.assertionResults
  const cases = files(units[0]!)
  assert.deepEqual(
    cases.map((t) => ('title' in t ? t.title : '')).sort(),
    [...scientificTitles].sort(),
    'Incomplete reference set',
  )
  assert(
    files(units[1]!).some(
      (t) =>
        'title' in t &&
        t.title ===
          'rewinds off-camera authored crossings and recovers either source without rendering its original',
    ),
  )
  for (const id of caseIds) {
    const file = read(dir, id + '.emberwane.json')
    const input = JSON.parse(file.toString())
    const row = JSON.parse(read(dir, id + '.json').toString())
    const pin = pins[id]
    assert.equal(input.title, pin.title)
    assert.equal(input.fileVersion, 2)
    assert.equal(row.id, id)
    assert.equal(row.fileBytes, file.byteLength)
    assert(row.trajectoryBytes > 0 && row.trajectoryBytes <= 32 * 1024 * 1024)
    assert(Number.isFinite(row.prepareMs) && row.prepareMs >= 0)
    assert.deepEqual(
      row.events.map((e: { id: string }) => e.id),
      input.scenario.meteors.map((m: { id: string }) => m.id),
    )
    const event = row.events.find((e: { id: string }) => e.id === pin.id)
    assert.equal(event.peakMs, pin.peak)
    assert(Math.abs(event.peak.opticalW - pin.watts) <= pin.watts * 1e-7)
    if (pin.received === null) assert.equal(event.received, null)
    else assert(Math.abs(event.received - pin.received) <= 1e-8)
  }
  for (const id of lightIds) {
    const input = JSON.parse(read(dir, id + '.emberwane.json').toString())
    const row = JSON.parse(read(dir, id + '.json').toString())
    assert.equal(row.id, id)
    assert.equal(input.fileVersion, 2)
    assert.deepEqual(
      row.parts.map((p: { id: string }) => p.id),
      input.scenario.meteors.map((m: { id: string }) => m.id),
    )
    assert(row.bytes > 0 && row.bytes <= 32 * 1024 * 1024)
    assert(Number.isFinite(row.maxError) && row.maxError >= 0 && row.maxError < 3e-6)
    assert(row.added.eastCdM2 > 0 && row.added.scatteredLux > 0)
    assert.equal(row.timings.samples, 48)
    assert(
      row.timings.medianMs > 0 &&
        Number.isFinite(row.timings.p95Ms) &&
        row.timings.p95Ms >= row.timings.medianMs,
    )
  }
  const limits = JSON.parse(read(dir, 'limits.json').toString())
  assert.equal(limits.count, 32)
  assert(limits.four <= 32 * 1024 * 1024 && limits.five > 32 * 1024 * 1024)
  assert.deepEqual(limits.progress, [1, 2, 3])
  assert.equal(limits.afterRelease, 0)
  assert.equal(limits.workers, 0)
  return outcome
}

export interface VisualResult {
  engine: Engine
  id: Target
  utc: string
  prepareMs: number
  input: string
  opening: {
    view: { azimuth: number; altitude: number; fov: number }
    time: { kind: string; utcMs: number }
  }
  light: {
    core: number
    bright: number
    extent: number
    upper: number
    lower: number
    rgb: number[]
  }
  readings: Record<string, string> | null
}
type Patch = { sky: number; terrain: number }
interface LightingResult extends Patch {
  id: 'D02'
  landscape: (typeof landscapes)[number]
  engine: Engine
  input: string
  utcMs: number
  singles: Patch[]
}
export interface AuthoredEvidence {
  views: VisualResult[]
  lighting: LightingResult[]
  journeys: Record<string, unknown>
}
export function confirmView(row: VisualResult, id: Target, engine: Engine, hash: string) {
  const pin = id === 'horizon' ? horizon : pins[id]
  assert.equal(row.id, id)
  assert.equal(row.engine, engine)
  assert.equal(row.input, hash)
  assert.equal(row.utc, new Date(Math.floor(pin.peak / 1000) * 1000).toISOString())
  assert.deepEqual(row.opening.time, { kind: 'absolute', utcMs: pin.peak })
  assert.deepEqual(row.opening.view, { azimuth: targets[id].az, altitude: targets[id].alt, fov: 8 })
  assert(Number.isFinite(row.prepareMs) && row.prepareMs >= 0)
  const { light, readings: data } = row
  assert.equal(light.rgb.length, 3)
  assert(light.rgb.every((n) => Number.isSafeInteger(n) && n >= 0))
  if (id === 'A07') {
    assert.equal(data, null)
    assert.equal(light.bright, 0)
    return
  }
  assert(light.core > 0 && light.bright >= light.core && light.extent > 0, 'Missing meteor light')
  if (['A01', 'A03', 'A04', 'A05'].includes(id))
    assert(light.upper > light.lower && light.extent > 50, 'Missing or reversed meteor trail')
  assert(data)
  if (id === 'A04') {
    assert(data['Fragment peak UTC'])
    assert.match(data['Fragment optical power']!, /\d/)
  }
  assert.equal(data.Entry, pin.id)
  assert.equal(data['Flight model'], 'Experiment')
  assert.equal(
    data['Captured UTC'],
    new Date(pin.peak).toISOString().replace('T', ' ').replace('Z', ' UTC'),
  )
  for (const label of readings) {
    const key: string =
      id === 'A04' && (label === 'Height' || label === 'Air-relative speed')
        ? 'Lead ' + label.toLowerCase()
        : label
    assert(data[key]?.trim(), 'Missing measurement ' + key)
    if (!['Entry', 'Flight model', 'Simulated outcome'].includes(key))
      assert.match(data[key]!, /\d/)
  }
  assert.match(data['Simulated outcome']!, /^(Seen|Missed)$/)
  if (id === 'A03') assert.equal(data['Simulated outcome'], 'Missed')
}

export function inspectAuthored(
  report: JSONReport,
  engine: Engine,
  dir: string,
  rows: AuthoredEvidence,
) {
  assert.equal(report.config.rootDir, resolve('e2e-authored'))
  const chromium = engine === 'chromium'
  const cases = views(engine)
  const names = [
    ...cases.map(visualTitle),
    ...landscapes.map(lightingTitle),
    ...(chromium ? specials : []),
  ]
  const tests = report.suites.flatMap((s) =>
    s.specs.flatMap((spec) => spec.tests.map((test) => ({ title: spec.title, test }))),
  )
  if (
    tests.length !== names.length ||
    names.some((n) => tests.filter((t) => t.title === n).length !== 1)
  )
    return incomplete('Expected exactly one result for each authored journey in ' + engine)
  const outcome = browserResult(
    report,
    [
      'visual.spec.ts',
      'lighting.spec.ts',
      ...(chromium ? ['lifecycle.spec.ts', 'upgrade.spec.ts'] : []),
    ],
    'authored-' + engine,
  )
  if (outcome.status !== 'pass') return outcome
  for (const { title, test } of tests) {
    assert.equal(test.projectName, engine)
    const id = cases.find((id) => visualTitle(id) === title)
    const measurements = test.annotations.filter(
      (a) => a.type === (title === specials[0] ? 'workspace-evidence' : 'authored'),
    )
    if (measurements.length !== 1 || !measurements[0]?.description)
      return incomplete('Missing measurements for ' + title)
    const data = JSON.parse(measurements[0].description)
    const landscape = landscapes.find((name) => title === lightingTitle(name))
    if (!id && !landscape) {
      if (title === specials[0]) {
        assert.deepEqual(data.before, data.after)
        assert.equal(data.oldBundle, entryFrom(dir, 'historical.json'))
        assert.equal(data.newBundle, entryFrom(dir, 'artifact/files.json'))
        assert.notEqual(data.oldBundle, data.newBundle)
        assert.deepEqual([data.saved, data.applied, data.privateTrial], [316, 710, 880])
        assert.equal(data.file, sha256(read(dir, 'references/variation.emberwane.json')))
        assert.equal(new Set(data.ids).size, 2)
      } else if (title === specials[1]) {
        assert.deepEqual(data.initial, data.restored)
        assert.equal(data.initial.entry, 'authored:summer')
        assert.deepEqual(data.events, ['authored:primary', 'authored:summer'])
      } else {
        assert.deepEqual(data.workers, { peak: 1, started: 103, pending: 0 })
        assert.equal(data.events, 32)
        assert.equal(data.restored, 1)
        assert.equal(data.times.length, 3)
        assert(data.times.every((n: number) => Number.isFinite(n) && n > 0))
      }
      rows.journeys[title] = data
      continue
    }
    const keyPrefix = engine + '-' + (landscape ? 'D02-' + landscape : id)
    const input = sha256(
      read(
        dir,
        'references/' + (landscape ? 'D02' : id === 'horizon' ? 'A06' : id) + '.emberwane.json',
      ),
    )
    const images = test.results[0]!.attachments
    const get = (key: string) => {
      const list = images.filter((a) => a.name === key && a.contentType === 'image/png')
      if (list.length !== 1 || !list[0]?.body) return
      const bytes = Buffer.from(list[0].body, 'base64')
      assert.equal(bytes.toString('ascii', 1, 4), 'PNG')
      const size = landscape ? 512 : key.startsWith('flight') ? 160 : 200
      assert.equal(bytes.readUInt32BE(16), size)
      assert.equal(bytes.readUInt32BE(20), size)
      writeFileSync(join(dir, keyPrefix + '-' + key + '.png'), bytes)
      return list[0].body
    }
    const control = get('control'),
      direct = get('direct'),
      after = get('recovered')
    if (!control || !direct || !after) return incomplete('Missing sky images for ' + title)
    assert.equal(direct === after, true, 'Changed observation crop')
    if (landscape) {
      assert.equal(control === direct, false, 'Missing environmental illumination')
      assert.equal(data.input, input)
      assert.equal(data.landscape, landscape)
      rows.lighting.push({ ...data, engine })
      continue
    }
    assert(id)
    const row: VisualResult = { ...data, engine }
    confirmView(row, id, engine, input)
    assert.equal(control === direct, id === 'A07', 'Unexpected meteor visibility')
    if (id !== 'A07') {
      const before = get('flight'),
        replay = get('flight-recovered')
      if (!before || !replay) return incomplete('Missing Flight capture for ' + title)
      assert.equal(before === replay, true, 'Changed Flight crop')
    }
    rows.views.push(row)
  }
  return outcome
}

function entryFrom(dir: string, file: string) {
  const list = JSON.parse(read(dir, file).toString()).files.filter((f: { path: string }) =>
    /^assets\/index-[\w-]+\.js$/.test(f.path),
  )
  assert.equal(list.length, 1)
  return list[0].sha256
}

export function parity(rows: AuthoredEvidence) {
  assert.deepEqual(Object.keys(rows.journeys).sort(), [...specials].sort())
  const expected = engines.flatMap((engine) => views(engine).map((id) => engine + id))
  assert.deepEqual(rows.views.map((r) => r.engine + r.id).sort(), expected.sort())
  for (const engine of engines)
    for (const landscape of landscapes) {
      const matches = rows.lighting.filter(
        (row) => row.engine === engine && row.landscape === landscape,
      )
      assert.equal(matches.length, 1, 'Missing or duplicated lighting replay')
      const row = matches[0]!
      assert.equal(row.id, 'D02')
      assert.equal(row.utcMs, 1797235288297)
      assert.equal(row.singles.length, 2)
      for (const patch of ['sky', 'terrain'] as const) {
        assert(Number.isFinite(row[patch]) && row[patch] <= 255)
        for (const single of row.singles)
          assert(
            single[patch] > 0 && row[patch] > single[patch],
            'Missing light from one of the fireballs',
          )
      }
    }
  let matched = 0
  for (const engine of engines) {
    const find = (id: Target) => rows.views.find((r) => r.id === id && r.engine === engine)!
    const opening = find('A01')
    const twins = find('A03')
    const sodium = find('A05')
    const total = (r: VisualResult) => r.light.rgb.reduce((a, b) => a + b, 0)
    assert(total(twins) > total(opening), 'Coincident addition supplied no extra light')
    assert(
      opening.light.rgb[0]! > opening.light.rgb[1]! && sodium.light.rgb[1]! > sodium.light.rgb[0]!,
      'Custom spectrum did not change the image as expected',
    )
    if (engine === 'chromium') continue
    for (const id of views(engine)) {
      const base = rows.views.find((r) => r.engine === 'chromium' && r.id === id)!
      const next = find(id)
      assert.equal(next.input, base.input)
      assert.deepEqual(next.opening, base.opening)
      assert.deepEqual(
        next.readings,
        base.readings,
        'Scientific difference for ' + engine + ' ' + id,
      )
      matched++
    }
  }
  return matched
}

export function writeResults(dir: string, rows: AuthoredEvidence) {
  const matched = parity(rows)
  const summary = [
    '# Authored meteor qualification',
    '',
    'See [verdict](summary.md), [browser measurements](authored.json) and [resource bounds](references/limits.json). Files contain synthetic test sites and names. Reference openings are the saved sky. The visual tests focus each event at its pinned peak with motion off and gain on.',
    '',
    '| Case | Reference | Events | Trajectory bytes | Preparation (ms) | Measurements |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    ...caseIds.map((id) => {
      const r = JSON.parse(read(dir, 'references/' + id + '.json').toString())
      return (
        '| ' +
        [
          id,
          '[' + pins[id].title + '](references/' + id + '.emberwane.json)',
          r.events.length,
          r.trajectoryBytes,
          r.prepareMs.toFixed(2),
          '[Science](references/' + id + '.json)',
        ].join(' | ') +
        ' |'
      )
    }),
    '',
    'Preparation above uses the local solver and a controlled worker boundary. Browser opening times below include the file review handoff and first draw. Compare images within the same engine. Pixels brighter than the control are a presentation check, independent of reported optical watts.',
    '',
    '| Engine | Case | Open (ms) | Core pixels | Control | Direct | Rewind | Flight | Rewind |',
    '| --- | --- | ---: | ---: | --- | --- | --- | --- | --- |',
    ...rows.views.map((row) => {
      const { engine, id } = row
      const link = (key: string) => '[PNG](' + engine + '-' + id + '-' + key + '.png)'
      return (
        '| ' +
        [
          engine,
          visualTitle(id),
          row.prepareMs.toFixed(1),
          row.light.core,
          link('control'),
          link('direct'),
          link('recovered'),
          ...(id === 'A07' ? ['Hidden', 'Hidden'] : [link('flight'), link('flight-recovered')]),
        ].join(' | ') +
        ' |'
      )
    }),
    '',
    '## Environmental illumination',
    '',
    'Eight additional files open paused before the crossing. The field error compares each combined channel with its isolated contributions. Times cover source sampling, atmosphere, surface projection and beam packing over 48 changing instants after eight warmups. They exclude head rendering, GPU and UI work.',
    '',
    '| Case | Scenario | Events | Maximum relative error | Median (ms) | p95 (ms) |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
    ...lightIds.map((id) => {
      const r = JSON.parse(read(dir, 'references/' + id + '.json').toString())
      const title = JSON.parse(read(dir, 'references/' + id + '.emberwane.json').toString()).title
      return (
        '| [' +
        id +
        '](references/' +
        id +
        '.json) | [' +
        title +
        '](references/' +
        id +
        '.emberwane.json) | ' +
        r.parts.length +
        ' | ' +
        r.maxError.toExponential(2) +
        ' | ' +
        r.timings.medianMs.toFixed(2) +
        ' | ' +
        r.timings.p95Ms.toFixed(2) +
        ' |'
      )
    }),
    '',
    'D02 at 08:01:28.297 UTC with both heads out of view. Mean increases in 8-bit display codes refer to the sampled sky and ground patches.',
    '',
    '| Engine | Landscape | Sky | Terrain | Off | Both | Rewind |',
    '| --- | --- | ---: | ---: | --- | --- | --- |',
    ...rows.lighting.map((r) => {
      const images = ['control', 'direct', 'recovered'].map(
        (key) => '[PNG](' + r.engine + '-D02-' + r.landscape + '-' + key + '.png)',
      )
      return (
        '| ' +
        [r.engine, r.landscape, r.sky.toFixed(2), r.terrain.toFixed(2), ...images].join(' | ') +
        ' |'
      )
    }),
    '',
    'The [upgraded variation](references/variation.emberwane.json) contains the applied Perseid and relocated copy. The original save and private trial remain separate. The tests also compare both populations after a site, shower, epoch, cut and seed round trip and exercise cancellation, budget failure and graphics recovery.',
    '',
  ]
  save(dir, 'authored.json', JSON.stringify(rows, null, 2) + '\n')
  save(dir, 'authored.md', summary.join('\n'))
  return pass(
    caseIds.length +
      lightIds.length +
      ' references · ' +
      rows.lighting.length +
      ' environmental replays · ' +
      rows.views.length +
      ' visual replays · ' +
      matched +
      ' cross-engine comparisons · ' +
      specials.length +
      ' packaged journeys',
  )
}
