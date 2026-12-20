import { assert, expect, it } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { resolveScenario } from '../scenarios'
import { compositionProfiles } from '../simulation/composition/profiles'
import { breakupDefaults } from '../simulation/fragmentation/settings'
import { flight, flightCompatibility } from './flight'
import { sampleFlight } from './flightFixture'
import { read } from './workspaceReader'

const sky = guideScenario()
const base = sampleFlight(sky)
const trial = {
  massMg: 450000,
  speedKmS: 35,
  densityKgM3: 2000,
  heatMJkg: 8,
  efficiencyPercent: 0.7,
}
const breakup = breakupDefaults('combined')
function edited() {
  const inputs = {
    ...base,
    model: 'experiment',
    settings: { camo: true, shell: false },
    previous: {
      thermal: { camo: false, shell: true },
      trial: {
        experiment: { ...trial, massMg: 0.01, densityKgM3: 100 },
        breakup: breakupDefaults('split'),
      },
    },
    trial,
    breakup,
    useMaterial: true,
    spectral: true,
    compositionSettings: compositionProfiles.enriched,
    appearanceA: {
      ...base.appearanceA,
      trainGlare: 0,
      illumination: { ...base.appearanceA.illumination, mode: 'physical' },
    },
    conditions: { ...base.conditions, limit: 0 },
    landscapeId: 'mountain-valley',
    graphRange: { fromMs: base.entry.utcMs, toMs: base.entry.utcMs + 20 },
    pinnedProbe: { azimuthDeg: 37.25, altitudeDeg: 44.5 },
  } as const
  return { ...inputs, compatibility: flightCompatibility(sky, inputs) }
}

it.each(['watch', 'watchPerseids'] as const)(
  'rebuilds the %s crossing by identity and preserves the distinct private lens',
  (id) => {
    const scenario = guideScenario(id)
    const input = sampleFlight(scenario)
    const result = read(flight(scenario), structuredClone(input))
    assert(result.ok)
    expect(result.value).toStrictEqual(input)
    expect(result.value.view.fov).toBe(1)
    expect(result.value.compatibility.thermal).toBeNull()
    expect(result.value.compatibility.material).toBeNull()
    expect(
      read(flight(scenario), { ...input, entry: { ...input.entry, utcMs: input.entry.utcMs + 1 } }),
    ).toMatchObject({ ok: false, reason: 'invalid' })
  },
)

it('keeps the original baseline, requested changes, last successful inputs and both looks independent', () => {
  const input = edited()
  const result = read(flight(sky), input)
  assert(result.ok)
  expect(result.value).toStrictEqual(input)
  expect(result.value.baseline.trial).toBeNull()
  expect(result.value.previous.trial?.experiment.massMg).toBe(0.01)
  expect(result.value.trial?.massMg).toBe(450000)
  expect(result.value.appearanceA.trainGlare).toBe(0)
  expect(result.value.appearanceB).not.toHaveProperty('trainGlare')
  expect(result.value.previous.trial?.experiment).not.toBe(input.previous.trial.experiment)
  expect(Object.isFrozen(result.value.breakup)).toBe(true)
  expect(Object.isFrozen(result.value.compositionSettings.fractions)).toBe(true)
  expect(sky.presentation.spectral).toBe(false)
})

it('validates only the additional scientific revisions used by the investigation', () => {
  const input = edited()
  for (const key of [
    'thermal',
    'material',
    'breakup',
    'appearance',
    'composition',
    'emission',
    'illumination',
    'obstruction',
  ] as const) {
    const dependency = input.compatibility[key]
    expect(dependency).not.toBeNull()
    const changed = {
      ...input.compatibility,
      [key]: typeof dependency === 'number' ? 99 : 'changed',
    }
    const result = read(flight(sky), { ...input, compatibility: changed })
    expect(result).toMatchObject({
      ok: false,
      reason: 'incompatible',
      message: expect.stringContaining(key),
    })
  }
  expect(resolveScenario(sky).ok).toBe(true)
  expect(read(flight(sky, true), base)).toMatchObject({ ok: false, reason: 'incompatible' })
  const compare = { ...base, compare: true }
  expect(flightCompatibility(sky, compare).classical).toBeTypeOf('number')
  expect(read(flight(sky), compare)).toMatchObject({ ok: false, reason: 'incompatible' })
})

it('checks private controls, display settings and operands of a failed request before use', () => {
  const input = edited()
  const wrong = [
    { rate: 120 },
    { step: 2 },
    { utcMs: input.entry.utcMs - 1 },
    { skyPeakMs: Infinity },
    { view: { ...input.view, fov: 0.99 } },
    { componentId: 'other/body' },
    { trial: null },
    { trial: { ...trial, efficiencyPercent: 6 } },
    { trial: { ...trial, massMg: 0.009 } },
    {
      previous: {
        ...input.previous,
        trial: { experiment: { ...trial, heatMJkg: 0 }, breakup: null },
      },
    },
    { breakup: { ...breakup, batches: 9 } },
    { breakup: { ...breakup, bins: 17 } },
    { breakup: { ...breakup, minDiameterUm: 600 } },
    { breakup: { ...breakup, trigger: 'mass', threshold: 101 } },
    {
      compositionSettings: {
        ...input.compositionSettings,
        fractions: { ...input.compositionSettings.fractions, other: 1 },
      },
    },
    { appearanceA: { ...input.appearanceA, trainGlare: 0.3 } },
    {
      appearanceB: {
        ...input.appearanceB,
        exposure: { ...input.appearanceB.exposure, shutterMs: 181 },
      },
    },
    { conditions: { ...input.conditions, observerSeed: -1 } },
    { graphRange: { ...input.graphRange, toMs: input.entry.utcMs + 19 } },
    { elementMetric: 'fraction', flashMetric: 'surfaceSky' },
  ]
  for (const patch of wrong)
    expect(read(flight(sky), { ...input, ...patch })).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
  const getter = Object.defineProperty({ ...input }, 'previous', {
    get() {
      throw Error('Untrusted accessor')
    },
  })
  expect(read(flight(sky), getter)).toMatchObject({ ok: false, reason: 'invalid' })
  expect(read(flight(sky), { ...input, trace: new Uint8Array() })).toMatchObject({
    ok: false,
    reason: 'invalid',
  })
})

it('preserves dependencies when an edited recipe is no longer displayed', () => {
  const edited = {
    ...base,
    spectral: false,
    useMaterial: false,
    compositionSettings: compositionProfiles.depleted,
    appearanceB: {
      ...base.appearanceB,
      illumination: { ...base.appearanceB.illumination, gain: 1000 },
    },
  }
  const revisions = flightCompatibility(sky, edited)
  expect(revisions.illumination).not.toBeNull()
  expect(revisions.composition).not.toBeNull()
  const spectrum = { ...base, emissionSettings: { ...base.emissionSettings, sodium: 1.2 } }
  expect(flightCompatibility(sky, spectrum).emission).not.toBeNull()
  expect(flightCompatibility(sky, spectrum).thermal).toBeNull()
})
