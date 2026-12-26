import { expect, it, vi } from 'vitest'
import { cloudFrame, cloudTransmission } from '../../../src/simulation/clouds/field'
import { defaultStructure } from '../../../src/simulation/clouds/morphology'
import { editLayer, weather } from '../../../src/simulation/clouds/weather'
import {
  comparisonSettings,
  changeStructure,
  freeze,
  profileLabel,
  resolveField,
  setAxis,
  swapModels,
} from './morphology'
import { initialSettings, scenes } from './scenes'
import { skyRay } from './weather'
import { compareCrossing, moonlitKey } from './measurements'

const initial = () => ({
  ...initialSettings(scenes[1]!),
  ...comparisonSettings(true),
  field: weather('broken', 126, moonlitKey - 7991, { radius: 6371.18 }),
})

it('freezes structure only, follows model swaps, and releases into the shared values', () => {
  const s = initial()
  s.right = s.left
  s.split = true
  freeze(s, 'left')
  const frozen = resolveField(s, 'left')
  changeStructure(s, 'low', { development: 0.9 })
  expect(resolveField(s, 'left')).toEqual(frozen)
  expect(resolveField(s, 'right').morphology!.low.development).toBe(0.9)
  expect(() => changeStructure(s, 'high', { length: NaN })).toThrow()
  const before = cloudFrame(frozen, moonlitKey)
  s.field = editLayer(s.field, 'low', { speed: 31 }, moonlitKey)
  expect(cloudFrame(resolveField(s, 'left'), moonlitKey + 10000).low.offsets).not.toEqual(
    before.low.offsets,
  )
  swapModels(s)
  expect(profileLabel(s, 'right')).toContain('frozen')
  expect(resolveField(s, 'right').morphology!.low).toEqual(defaultStructure())
  expect(resolveField(s, 'right').low.speed).toBe(31)
  freeze(s, null)
  expect(resolveField(s, 'left')).toEqual(resolveField(s, 'right'))
})

it('isolates either deck without resetting weather or freezing time', () => {
  const s = initial()
  const stored = structuredClone(s.field)
  expect(resolveField(s, 'right').morphology).toBeUndefined()
  for (const deck of ['low', 'high'] as const) {
    s.isolation = deck
    const w = resolveField(s, 'left')
    expect(w[deck]).toEqual(stored[deck])
    expect(w[deck === 'low' ? 'high' : 'low'].depth).toBe(0)
  }
  s.isolation = 'both'
  s.split = true
  s.method = 'A'
  freeze(s, 'right')
  setAxis(s, 'sampling')
  expect(s).toMatchObject({ method: 'B', other: 'C', trial: 'reference', split: false })
  setAxis(s, 'shape')
  expect(s.frozen?.side).toBe('right')
  expect(s.field).toEqual(stored)
})

it('provides seven new study cases and preserves the original crossing', async () => {
  vi.stubGlobal('location', { search: '?phase=c52' })
  vi.resetModules()
  try {
    const { initialSettings, scenes, scenario } = await import('./scenes')
    expect(scenes).toHaveLength(22)
    const settings = scenes.map((s) => initialSettings(s))
    expect(settings.every((s) => s.axis === 'shape' && s.left === 'specialized')).toBe(true)
    for (const s of scenes.slice(15)) expect(scenario(s).sky).not.toHaveProperty('weather')
    expect(settings[15]!.field!.low.speed).toBe(0)
    expect(settings[20]!.field!.regions).toHaveLength(3)
    const crossing = settings[5]!,
      gap = settings[21]!
    expect(crossing.field!.seed).toBe(126)
    expect(gap.field!.regions[0]?.kind).toBe('clearing')
    const original = compareCrossing(resolveField(crossing, 'right'))
    expect(original.cloudy!.magnitude).toBeCloseTo(2.425789, 4)
    const controlled = compareCrossing(resolveField(gap, 'left'))
    expect(controlled.id).toEqual(original.id)
    expect(controlled.cloudy!.fraction).toBeLessThan(1)
    const ray = skyRay({ azimuth: 256.15, altitude: 37, fov: 42 })
    expect(cloudTransmission(cloudFrame(resolveField(gap, 'left'), moonlitKey), ray)).toBe(1)
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})
