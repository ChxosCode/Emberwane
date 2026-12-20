import { describe, expect, it, vi } from 'vitest'
import { profileKey } from '../simulation/materials'
import { createShowerRegistry } from '../simulation/showers'
import { numericalOnlyShower, testShower } from '../simulation/showers/fixture'
import { defaultConditions } from '../simulation/visibility/environment'
import {
  createScenario,
  currentCatalog,
  openingAt,
  resolveScenario,
  type ScenarioIssue,
  type ScenarioResult,
  type ScenarioValues,
} from './index'

// Use deliberately different camera and reference directions, an inactive
// breakup choice and an explicit motion suggestion on a still landscape.
function example() {
  const epochUtcMs = Date.UTC(2026, 11, 14, 8)
  return {
    sky: {
      epochUtcMs,
      site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
      landscapeId: 'mountain-valley',
      shower: { id: 'GEM', version: 1 },
      seed: 0,
      model: 'empirical',
      profile: 'mixture',
      structure: 'erosion',
      minimumMg: 10,
      conditions: {
        ...defaultConditions,
        observerSeed: 0xffffffff,
        azimuthDeg: 137,
        limit: 0,
        sensitivity: -0.3,
      },
    },
    presentation: {
      entries: false,
      flights: false,
      paths: true,
      enhanced: true,
      spectral: false,
      optics: 'reference',
      appearance: 'detailed',
      milkyWay: false,
      planets: true,
      twinkling: false,
      grassMotion: true,
    },
    opening: openingAt(epochUtcMs - 10_932.125, { azimuth: 359.625, altitude: 12.25, fov: 42.5 }),
  } satisfies ScenarioValues
}

function valid(result: ScenarioResult) {
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result
}

function rejects(result: ScenarioResult, path: string, code: ScenarioIssue['code'] = 'invalid') {
  expect(result).toEqual({
    ok: false,
    issues: expect.arrayContaining([
      expect.objectContaining({ path, code, message: expect.stringMatching(/\S/) }),
    ]),
  })
}

describe('portable scenario values', () => {
  it('owns deeply frozen plain values, without freezing or aliasing its inputs', () => {
    const input = example()
    const source = structuredClone(input)
    const { scenario, resolved } = valid(createScenario(source))
    source.sky.site.latitudeDeg = 10
    source.sky.shower.id = 'PER'
    source.sky.conditions.observerSeed = 5
    expect(scenario).toMatchObject(input)
    expect(resolved.openingUtcMs).toBe(input.sky.epochUtcMs - 10_932.125)
    expect(scenario.opening).toMatchObject({ autoplay: false, rate: 1 })
    expect(Object.keys(scenario).sort()).toEqual([
      'compatibility',
      'formatVersion',
      'opening',
      'presentation',
      'sky',
    ])
    expect(scenario.sky.shower).toStrictEqual({ id: 'GEM', version: 1 })
    expect(scenario.sky.shower).not.toBe(resolved.shower)
    function frozen(value: unknown) {
      if (!value || typeof value !== 'object') return
      expect(Object.isFrozen(value)).toBe(true)
      for (const item of Object.values(value)) frozen(item)
    }
    frozen(scenario)
    const plain = JSON.parse(JSON.stringify(scenario))
    const replayed = valid(resolveScenario(plain))
    frozen(replayed.scenario)
    plain.opening.view.fov = 90
    expect(replayed.scenario).toStrictEqual(scenario)
  })

  it('preserves explicit false, automatic, zero and inactive settings independently', () => {
    const input = example()
    const a = valid(createScenario(input)).scenario
    const b = valid(
      createScenario({
        ...input,
        sky: { ...input.sky, conditions: { ...input.sky.conditions, limit: null } },
        presentation: { ...input.presentation, twinkling: null, grassMotion: null },
      }),
    ).scenario
    expect(a.presentation).toEqual(input.presentation)
    expect(a.sky.conditions.limit).toBe(0)
    expect(b.sky.conditions.limit).toBeNull()
    expect(b.presentation).toMatchObject({ twinkling: null, grassMotion: null })
    expect(b.sky).toMatchObject({ profile: 'mixture', structure: 'erosion' })
    expect(b.compatibility).toMatchObject({ material: null, breakup: null, emission: null })
  })

  it('keeps a signed offset distinct from the resolved instant when moving the start', () => {
    const input = example()
    const { scenario, resolved } = valid(
      createScenario({
        ...input,
        opening: { ...input.opening, time: { kind: 'relative', offsetMs: -125.25 } },
      }),
    )
    const moved = valid(
      resolveScenario({
        ...scenario,
        sky: { ...scenario.sky, epochUtcMs: scenario.sky.epochUtcMs + 60000 },
      }),
    )
    expect(moved.scenario.opening).toEqual(scenario.opening)
    expect(moved.resolved.openingUtcMs).toBe(resolved.openingUtcMs + 60000)
    expect(valid(resolveScenario(moved.scenario))).toEqual(moved)
  })
})

describe('validation before resolution', () => {
  const saved = valid(createScenario(example())).scenario

  it('reports field paths without stripping private keys or coercing invalid values', () => {
    const read = vi.fn(() => 5)
    const sky = {
      ...saved.sky,
      conditions: { ...saved.sky.conditions, observerSeed: '1' },
      site: { latitudeDeg: 12 },
      workspace: undefined,
    }
    Object.defineProperty(sky, 'seed', { get: read })
    const result = resolveScenario({
      ...saved,
      sky,
      opening: { ...saved.opening, playing: true },
      experiment: null,
    })
    expect(read).not.toHaveBeenCalled()
    for (const field of ['experiment', 'sky.workspace', 'opening.playing'])
      rejects(result, field, 'unexpected')
    rejects(result, 'sky.site.longitudeDeg', 'missing')
    rejects(result, 'sky.site.elevationM', 'missing')
    rejects(result, 'sky.seed')
    rejects(result, 'sky.conditions.observerSeed')
    rejects(resolveScenario({ ...saved, compatibility: undefined }), 'compatibility')
    rejects(resolveScenario(example()), 'formatVersion', 'missing')
    rejects(resolveScenario({ ...saved, formatVersion: 2 }), 'formatVersion', 'unsupported-format')
    rejects(createScenario(saved), 'compatibility', 'unexpected')
  })

  it('requires plain records and complete, unambiguous time rules', () => {
    for (const value of [null, undefined, 7, [], new Date(), Object.create(saved)])
      rejects(resolveScenario(value), '$')
    const openingTime = (time: unknown) =>
      resolveScenario({ ...saved, opening: { ...saved.opening, time } })
    rejects(openingTime({ kind: 'elapsed', offsetMs: 1000 }), 'opening.time.kind')
    rejects(openingTime({ kind: 'relative' }), 'opening.time.offsetMs', 'missing')
    rejects(
      openingTime({ kind: 'absolute', utcMs: 0, offsetMs: 0 }),
      'opening.time.offsetMs',
      'unexpected',
    )
    rejects(openingTime({ kind: 'relative', offsetMs: Number.MAX_VALUE }), 'opening.time.offsetMs')
    rejects(openingTime({ kind: 'absolute', utcMs: Infinity }), 'opening.time.utcMs')
    for (const id of ['constructor', '__proto__', 'unknown'])
      rejects(
        resolveScenario({ ...saved, sky: { ...saved.sky, landscapeId: id } }),
        'sky.landscapeId',
        'unknown-resource',
      )
  })

  it('reserves space for the surrounding sky at both extremes of the astronomical clock', () => {
    for (const utcMs of [-8.64e15, 8.64e15]) {
      rejects(
        resolveScenario({ ...saved, opening: openingAt(utcMs, saved.opening.view) }),
        'opening.time.utcMs',
      )
    }
    const epochUtcMs = Date.UTC(1900, 0, 1)
    const result = valid(
      createScenario({
        ...example(),
        sky: { ...saved.sky, epochUtcMs },
        opening: { ...saved.opening, time: { kind: 'relative', offsetMs: -11_000.25 } },
      }),
    )
    expect(result.resolved.openingUtcMs).toBe(epochUtcMs - 11_000.25)
  })

  it('enforces editor domains even where the scientific solver accepts a wider range', () => {
    const { sky, opening, presentation } = saved
    for (const seed of [-1, 0x100000000, 1.2]) {
      const result = resolveScenario({
        ...saved,
        sky: { ...sky, seed, conditions: { ...sky.conditions, observerSeed: seed } },
      })
      rejects(result, 'sky.seed')
      rejects(result, 'sky.conditions.observerSeed')
    }
    const invalid = resolveScenario({
      ...saved,
      sky: {
        ...sky,
        epochUtcMs: 0.5,
        site: { latitudeDeg: 91, longitudeDeg: -181, elevationM: -501 },
        conditions: {
          ...sky.conditions,
          skyMag: 22.1,
          extinction: 0.01,
          sensitivity: 3,
          azimuthDeg: 360,
          limit: NaN,
          moonlight: 0,
        },
      },
      presentation: { ...presentation, grassMotion: 'auto', optics: 'unsupported' },
      opening: {
        ...opening,
        view: { azimuth: 360, altitude: -1, fov: 1 },
        rate: 3,
        autoplay: null,
      },
    })
    for (const path of [
      'sky.epochUtcMs',
      'sky.site.latitudeDeg',
      'sky.site.longitudeDeg',
      'sky.site.elevationM',
      'sky.conditions.skyMag',
      'sky.conditions.extinction',
      'sky.conditions.sensitivity',
      'sky.conditions.azimuthDeg',
      'sky.conditions.limit',
      'sky.conditions.moonlight',
      'presentation.grassMotion',
      'presentation.optics',
      'opening.view.azimuth',
      'opening.view.altitude',
      'opening.view.fov',
      'opening.rate',
      'opening.autoplay',
    ])
      rejects(invalid, path)
    const bounds = {
      ...saved,
      sky: {
        ...sky,
        site: { latitudeDeg: -90, longitudeDeg: 180, elevationM: 10000 },
        conditions: {
          ...sky.conditions,
          skyMag: 16,
          extinction: 0.8,
          sensitivity: -2,
          limit: -5,
          azimuthDeg: 359,
        },
      },
      opening: { ...opening, view: { azimuth: 0, altitude: 90, fov: 2 }, rate: 3600 },
    }
    expect(valid(resolveScenario(bounds)).scenario).toEqual(bounds)
  })
})

describe('compatibility of the configured sky', () => {
  const input = example()
  const { sky } = input
  const saved = valid(createScenario(input)).scenario
  const current = currentCatalog

  it('checks the actual shower and mass cut, including inactive choices', () => {
    const check = (edit: object) => resolveScenario({ ...saved, sky: { ...sky, ...edit } })
    rejects(check({ shower: { id: 'MISSING', version: 1 } }), 'sky.shower.id', 'unknown-resource')
    rejects(
      check({ shower: { id: 'GEM', version: 99 } }),
      'sky.shower.version',
      'incompatible-revision',
    )
    rejects(check({ minimumMg: 0.022 }), 'sky.minimumMg', 'unsupported-choice')
    rejects(check({ profile: 'population' }), 'sky.profile', 'unsupported-choice')
    rejects(check({ structure: 'population' }), 'sky.structure', 'unsupported-choice')
    rejects(check({ structure: 'unknown' }), 'sky.structure')
  })

  it('accepts a repaint but rejects a new silhouette', () => {
    const original = current.landscapes[sky.landscapeId]
    const repaint = { ...original, appearanceRevision: original.appearanceRevision + 1 }
    const withLandscape = (next: typeof original) => ({
      ...current,
      landscapes: { ...current.landscapes, [sky.landscapeId]: next },
    })
    expect(valid(resolveScenario(saved, withLandscape(repaint))).resolved.landscape).toBe(repaint)
    expect(Object.isFrozen(repaint)).toBe(false)
    rejects(
      resolveScenario(
        saved,
        withLandscape({ ...repaint, obstructionRevision: original.obstructionRevision + 1 }),
      ),
      'compatibility.obstructionRevision',
      'incompatible-revision',
    )
  })

  it('protects a configured Thermal solver even at 60×, while optional comparisons can evolve', () => {
    const later = {
      ...current,
      flightModels: { ...current.flightModels, thermal: current.flightModels.thermal + 1 },
    }
    const thermal = valid(
      createScenario({
        ...input,
        sky: { ...sky, model: 'thermal' },
        presentation: { ...input.presentation, flights: true, spectral: true },
        opening: { ...input.opening, rate: 60, autoplay: true },
      }),
    ).scenario
    expect(valid(resolveScenario(saved, later)).scenario).toEqual(saved)
    rejects(resolveScenario(thermal, later), 'compatibility.flightModel', 'incompatible-revision')
    expect(thermal.compatibility.material).toBe(profileKey('mixture'))
    expect(thermal.compatibility.breakup).toBeTruthy()
    expect(thermal.compatibility.emission).toBeTypeOf('number')
    const classical = valid(
      createScenario({ ...input, sky: { ...sky, model: 'classical' } }),
    ).scenario
    expect(classical.sky.structure).toBe('erosion')
    expect(classical.compatibility).toMatchObject({
      material: profileKey('mixture'),
      breakup: null,
    })
    for (const key of ['material', 'breakup', 'emission'] as const)
      rejects(
        resolveScenario({ ...thermal, compatibility: { ...thermal.compatibility, [key]: null } }),
        'compatibility.' + key,
        'incompatible-revision',
      )
  })

  it('verifies each shared revision separately without restamping an old sky', () => {
    for (const [key, value] of Object.entries({
      generator: 'v0',
      calibrationVersion: 99,
      sharedScience: 99,
    })) {
      const mismatch = { ...saved, compatibility: { ...saved.compatibility, [key]: value } }
      rejects(resolveScenario(mismatch), 'compatibility.' + key, 'incompatible-revision')
      expect(mismatch.compatibility).toEqual({ ...saved.compatibility, [key]: value })
    }
  })

  it('rejects replay when just one population loses support for the selected model', () => {
    const setup: ScenarioValues = {
      ...input,
      sky: { ...sky, shower: { id: testShower.id, version: testShower.version }, minimumMg: 1 },
    }
    const original = valid(
      createScenario(setup, { ...current, showers: createShowerRegistry([testShower]) }),
    )
    const later = createShowerRegistry([
      {
        ...testShower,
        defaults: { ...testShower.defaults, model: 'thermal' },
        populations: testShower.populations.map((p) =>
          p.id === 'slow' ? { ...p, models: { empirical: null } } : p,
        ),
      },
    ])
    rejects(
      resolveScenario(original.scenario, { ...current, showers: later }),
      'sky.model',
      'unsupported-choice',
    )
  })

  it('resolves population defaults and refuses an unavailable model without falling back', () => {
    const catalog = { ...current, showers: createShowerRegistry([numericalOnlyShower]) }
    const setup: ScenarioValues = {
      ...input,
      sky: {
        ...sky,
        shower: { id: testShower.id, version: testShower.version },
        minimumMg: 1,
        profile: 'population',
        structure: 'population',
      },
    }
    rejects(createScenario(setup, catalog), 'sky.model', 'unsupported-choice')
    const custom = valid(
      createScenario({ ...setup, sky: { ...setup.sky, model: 'thermal' } }, catalog),
    )
    expect(custom.scenario.compatibility.material).toContain(profileKey('mixture'))
    expect(custom.scenario.compatibility.material).toContain(profileKey('reference'))
    expect(custom.scenario.compatibility.breakup).toBeTruthy()
    expect(valid(resolveScenario(custom.scenario, catalog)).resolved.shower).toBe(
      numericalOnlyShower,
    )
  })
})
