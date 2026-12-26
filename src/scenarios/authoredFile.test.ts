import { assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { changedSky, skyLink } from '../observer/scenarioLinks'
import { scenarioFileReview } from '../observer/scenarioFileReview'
import { readPlacement, placementDraft, reschedule } from '../observer/meteorSchedule'
import { defaultAurora } from '../simulation/aurora/config'
import { cloudField, defaultClouds } from '../simulation/clouds/config'
import { placeRegion, regionLimit } from '../simulation/clouds/weather'
import { createScenario, resolveScenario } from './index'
import { encodeScenarioFile, readScenarioFile, reviewSavedSky } from './file'
import { createMeteor, resolveMeteor, resolveMeteorSet, type AuthoredMeteor } from './meteors'
import { referenceMeteor, valid } from './meteors/fixture'
import { copyName, withName } from './meteors/names'

const guide = guideScenario()
const { values, epoch, site } = referenceMeteor()
const original = valid(createMeteor(values, epoch))
const named = withName(original.definition, 'Twin ✨')
const placement = { latitudeDeg: 42.200002334515, longitudeDeg: -88.12345678912345 }
const sibling = valid(
  createMeteor(
    {
      ...values,
      placement,
      role: 'addition',
      id: 'authored:a',
      time: { kind: 'relative', offsetMs: values.source.utcMs - epoch },
    },
    epoch,
  ),
)
const other = referenceMeteor('PER')
const summer = valid(createMeteor({ ...other.values, id: 'authored:summer' }, epoch))
function scenario(meteors: readonly AuthoredMeteor[]) {
  const result = createScenario({
    sky: guide.sky,
    presentation: guide.presentation,
    opening: guide.opening,
    meteors,
  })
  assert(result.ok)
  return result.scenario
}
const pair = scenario([named, sibling.definition])
const file = reviewSavedSky('Winter sky', pair)
const read = (object: unknown) => readScenarioFile(new Blob([JSON.stringify(object)]))

it('canonicalizes mixed positions, names, schedules and showers without changing private associations or draws', async () => {
  const events = [
    original.definition,
    withName(sibling.definition, 'Twin ✨'),
    withName(summer.definition, 'Twin ✨'),
  ]
  const sorted = scenario(events)
  expect(sorted.meteors!.map((e) => e.id)).toEqual([
    'authored:summer',
    'authored:a',
    'authored:primary',
  ])
  const reversed = { ...sorted, meteors: events }
  const baseline = resolveScenario(reversed)
  assert(baseline.ok)
  expect(changedSky(skyLink(baseline.scenario), sorted)).toBe(false)
  const encoded = encodeScenarioFile('Archive', reversed)
  assert(encoded.ok)
  const decoded = await readScenarioFile(encoded.blob)
  assert(decoded.ok)
  expect(decoded.value).toStrictEqual(reviewSavedSky('Archive', sorted))
  expect(decoded.value.fileVersion).toBe(2)
  const after = valid(resolveMeteorSet(decoded.value.scenario.meteors, epoch))
  expect(after.find('authored:a')!.incident).toEqual(sibling.incident)
  expect(after.replacementFor(original.original.id)!.entry).toStrictEqual(original.entry)
  expect(after.find('authored:summer')!.entry).toStrictEqual(summer.entry)
  const second = encodeScenarioFile(decoded.value.title, decoded.value.scenario)
  assert(second.ok)
  expect(await second.blob.text()).toBe(await encoded.blob.text())
  const moved = valid(resolveMeteorSet(decoded.value.scenario.meteors, epoch + 1000))
  expect(moved.find('authored:a')!.entry.utcMs).toBe(sibling.entry.utcMs + 1000)
  expect(moved.find('authored:primary')!.entry.utcMs).toBe(original.entry.utcMs)
})

it('keeps old shapes closed and preserves public names through relocation and restoration', () => {
  const draft = placementDraft(original, epoch, false)
  draft.mode = 'above'
  const moved = reschedule(named, readPlacement(draft, epoch, site))
  expect(valid(resolveMeteor(moved, epoch)).definition).toMatchObject({
    version: 3,
    name: named.name,
    placement: { latitudeDeg: site.latitudeDeg },
  })
  expect(withName(moved, '').version).toBe(2)
  draft.mode = 'original'
  const restored = reschedule(moved, readPlacement(draft, epoch, site))
  expect(restored).toEqual(named)
  expect(withName(restored, '')).toEqual(original.definition)
  expect(resolveMeteor({ ...original.definition, name: 'private' }, epoch).ok).toBe(false)
  expect(resolveMeteor({ ...sibling.definition, name: 'private' }, epoch).ok).toBe(false)
  expect(resolveMeteor({ ...original.definition, version: 3 }, epoch).ok).toBe(false)
  const getter = vi.fn()
  const malformed = Object.defineProperty({ ...named }, 'name', { get: getter })
  expect(resolveMeteor(malformed, epoch).ok).toBe(false)
  expect(getter).not.toHaveBeenCalled()
  for (const bad of [
    '',
    '   ',
    '   Twin',
    '\u200d',
    'a\u202eb',
    '\udfff',
    'a\nb',
    '🌠'.repeat(49),
    null,
    {},
  ])
    expect(resolveMeteor({ ...named, name: bad }, epoch).ok).toBe(false)
  const name = '🌠'.repeat(48)
  const first = copyName(name, [named])
  const second = copyName(name, [named, withName(named, first)])
  expect(Array.from(first)).toHaveLength(48)
  expect(second).toBe('🌠'.repeat(41) + ' copy 2')
})

it('includes original and exact relocated locations in a static review, including in fast Empirical skies', () => {
  const result = scenarioFileReview({
    ...pair,
    opening: { ...pair.opening, rate: 10, autoplay: true },
  })
  expect(result.fast).toBe(false)
  expect(result.authored).toMatchObject({
    fast: true,
    summary: '2 meteors · 1 replacement · 1 addition',
    relocated: 1,
  })
  const [first, second] = result.authored!.events
  expect(first!.label).toContain('1 of 2')
  expect(first!.rule).toBe('+6.533 s from start')
  expect(first!.details).toContain('Relocated entry · 42.200002334515° N · 88.12345678912345° W')
  expect(first!.details.filter((d) => d.startsWith('Original entry'))).toEqual(
    second!.details.filter((d) => d.startsWith('Original entry')),
  )
  expect(second!.label).toContain('Twin ✨')
  expect(second!.details).toContain('Emission · Material spectrum')
})

it('round-trips 32 full recipes at high precision, including Unicode and the v2 byte boundary', async () => {
  const events = Array.from(
    { length: 32 },
    (_, i) =>
      valid(
        createMeteor(
          {
            ...values,
            id: ('authored:' + String(i).padStart(64, '0')) as AuthoredMeteor['id'],
            role: i ? 'addition' : 'replacement',
            name: '🌠'.repeat(48),
            placement,
            time: { kind: 'relative', offsetMs: i * 5000 - 1234 },
            experiment: {
              massMg: 316.22222222222223,
              speedKmS: 35.11111111111111,
              densityKgM3: 2000.111111111111,
              heatMJkg: 6.222222222222222,
              efficiencyPercent: 0.7777777777777777,
            },
            appearance: {
              optics: 'refined',
              corePx: 1.123456789012345,
              envelope: 0.3123456789012345,
              glare: 0.1234567890123456,
            },
            breakup: {
              ...values.breakup!,
              fraction: 0.4321234543222212,
              threshold: 0.1333333333333333,
              dustFraction: 0.1231234123456789,
              minDiameterUm: 2.000123432112343,
              maxDiameterUm: 33.64848931232755,
              index: 0.3123482983246789,
              erosion: 0.23123489823123,
            },
          },
          epoch,
        ),
      ).definition,
  )
  const sky = scenario(events)
  const download = encodeScenarioFile('星'.repeat(120), sky)
  assert(download.ok)
  expect(download.blob.size).toBeGreaterThan(65536)
  expect(download.blob.size).toBeLessThan(131072)
  const atLimit = new Blob(['\uFEFF', download.blob, ' '.repeat(131072 - download.blob.size - 3)])
  const result = await readScenarioFile(atLimit)
  assert(result.ok)
  expect(result.value.scenario).toStrictEqual(sky)
  const { presentation, opening } = sky
  const withAurora = createScenario({
    sky: sky.sky,
    presentation,
    opening,
    meteors: events,
    aurora: {
      ...defaultAurora('creative'),
      enabled: true,
      placement: { kind: 'creative', anchor: site, bearingDeg: 125.25, distanceKm: 223.875 },
    },
  })
  assert(withAurora.ok)
  const mixed = encodeScenarioFile('星'.repeat(120), withAurora.scenario)
  assert(mixed.ok)
  const decoded = await readScenarioFile(mixed.blob)
  assert(decoded.ok)
  expect(decoded.value.scenario).toStrictEqual(withAurora.scenario)
  // The same byte budget must accommodate a full weather definition,
  // including independent identities and wind anchors for all placements.
  const clouds = { ...defaultClouds('heavy'), enabled: true }
  let field = cloudField(clouds, epoch, site.elevationM)
  for (let i = 0; i < regionLimit; i++) {
    field = placeRegion(
      field,
      'low',
      i % 2 ? 'clearing' : 'cloud',
      {
        x: Math.sin(i * 0.73) * 0.8,
        y: 0.6,
        z: Math.cos(i * 0.73) * 0.8,
      },
      epoch + i * 12345.6789,
    )
  }
  const combined = createScenario({
    sky: { ...sky.sky, atmosphere: 2 },
    presentation,
    opening,
    meteors: events,
    aurora: withAurora.scenario.aurora!,
    clouds: { ...clouds, regions: field.regions, nextId: field.nextId },
  })
  assert(combined.ok)
  const full = encodeScenarioFile('星'.repeat(120), combined.scenario)
  assert(full.ok)
  expect(full.blob.size).toBeLessThanOrEqual(131072)
  const restored = await readScenarioFile(full.blob)
  assert(restored.ok)
  expect(restored.value.scenario).toStrictEqual(combined.scenario)
  expect((await readScenarioFile(new Blob([atLimit, ' ']))).ok).toBe(false)
  expect((await read({ ...file, scenario: { ...sky, meteors: [...events, named] } })).ok).toBe(
    false,
  )
})

it('refuses an entire collection on a bad event, without exposing its contents in errors', async () => {
  const corrupt = (change: unknown) =>
    read({ ...file, scenario: { ...pair, meteors: [sibling.definition, change] } })
  for (const change of [
    { ...named, id: sibling.definition.id },
    { ...named, source: { ...named.source, seed: 1234 } },
    { ...named, compatibility: { ...named.compatibility, material: 'private' } },
    { ...named, private: 'private' },
    { ...named, version: 999 },
    { ...named, experiment: { ...named.experiment, private: 1 } },
  ]) {
    const result = await corrupt(change)
    assert(!result.ok)
    expect(result.message).toMatch(/^Meteor 2/)
    expect(result.message).not.toContain('private')
    expect(result).not.toHaveProperty('value')
  }
  expect(
    await read({
      ...file,
      scenario: { ...pair, meteors: [named, { ...named, id: 'authored:conflict' }] },
    }),
  ).toMatchObject({ ok: false, message: expect.stringMatching(/Meteor 2 conflicts/) })
  for (const invalid of [
    { ...file, fileVersion: 1 },
    { ...file, scenario: guide },
    { ...file, scenario: { ...pair, meteors: [] } },
  ])
    expect((await read(invalid)).ok).toBe(false)
  const duplicate = JSON.stringify(file).replace('"fractions":{', '"fractions":{"sod\\u0069um":1,')
  expect(await readScenarioFile(new Blob([duplicate]))).toMatchObject({
    ok: false,
    message: expect.stringContaining('duplicate fields'),
  })
})
