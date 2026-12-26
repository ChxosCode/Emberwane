import { expect, it, vi } from 'vitest'
import { defaultStructure } from '../../../src/simulation/clouds/morphology'
import {
  active,
  editRegion,
  movement,
  placeRegion,
  weather,
} from '../../../src/simulation/clouds/weather'
import {
  artPresets,
  artPreset,
  artRanges,
  artValues,
  initializeArtWeather,
  regenerateArtWeather,
  setArtWeather,
} from './artWeather'

function opening() {
  const s = {
    field: weather('fair', 153, 0, { radius: 6371.18 }),
    structure: { low: defaultStructure(), high: defaultStructure() },
  }
  initializeArtWeather(s, 'CL02')
  return s
}

it('starts the artistic field with the Phase A daylight low deck and no upper layer', () => {
  const s = opening()
  expect(s.field.seed).toBe(153)
  expect(s.field.low).toMatchObject({
    speed: 12,
    heading: 74,
    evolution: 1,
    base: 1.6,
    coverage: 37,
    scale: 2.9,
    depth: 5.2,
  })
  expect(s.field.low.thickness).toBeCloseTo(0.85, 12)
  expect(s.structure.low).toEqual(defaultStructure())
  expect(artPreset(s)).toBe('scattered')
  expect(active(s.field, 'high')).toBe(false)
})

it('keeps coverage monotone, bounded and reversible at every slider step across formation extremes', () => {
  const s = opening()
  for (const scale of [artRanges.scale[1], artRanges.scale[2]]) {
    for (const development of [0, 100]) {
      setArtWeather(s, { scale, development }, 0)
      let previous = -1
      for (let coverage = 0; coverage <= artRanges.coverage[2]; coverage++) {
        setArtWeather(s, { coverage }, 0)
        expect(artValues(s)).toMatchObject({ coverage, scale, development })
        expect(s.field.low.coverage).toBeGreaterThan(previous)
        previous = s.field.low.coverage
      }
      expect(previous).toBeLessThan(75)
      expect(s.field.low.thickness).toBeGreaterThan(0)
      expect(s.field.low.base).toBeGreaterThan(0)
      expect(s.field.low.depth).toBeGreaterThan(0)
    }
  }
  expect(() => setArtWeather(s, { development: NaN }, 0)).toThrow()
  setArtWeather(s, { coverage: 100, scale: 0.01, speed: 1000, development: -1 }, 0)
  expect(artValues(s)).toMatchObject({ coverage: 70, scale: 1.4, speed: 30, development: 0 })
})

it('preserves anchored wind, displaced aim, pinning and local seeds when controls change', () => {
  const s = opening(),
    up = { x: 0, y: 1, z: 0 }
  s.field = placeRegion(placeRegion(s.field, 'low', 'cloud', up, 0), 'low', 'clearing', up, 0)
  s.field = editRegion(s.field, 2, { drift: false }, 3000)
  const then = movement(s.field.low, 6)
  setArtWeather(s, { heading: 200, speed: 30 }, 6000)
  expect(movement(s.field.low, 6)).toEqual(then)
  const seeds = s.field.regions.map((r) => r.shapeSeed)
  setArtWeather(s, artPresets.heavy, 6000)
  expect(movement(s.field.low, 6)).toEqual(then)
  expect(s.field.regions.map((r) => r.drift)).toEqual([true, false])
  const shifted = s.field.regions.map((r) => r.ray)
  expect(shifted[0]?.x).toBeGreaterThan(shifted[1]!.x)
  expect(shifted[1]?.x).toBeGreaterThan(0)
  setArtWeather(s, artPresets.clear, 6000)
  expect(artPreset(s)).toBe('clear')
  expect(s.field.regions.map((r) => r.ray)).toEqual(shifted)
  regenerateArtWeather(s)
  expect(s.field.seed).not.toBe(153)
  expect(s.field.regions.map((r) => r.shapeSeed)).toEqual(seeds)
  expect(s.field.regions.map((r) => r.ray)).toEqual(shifted)
  expect(active(s.field, 'low')).toBe(true)
})

it('opens every D.1.5 shot with only low placements, retaining diagnostic gaps', async () => {
  vi.stubGlobal('location', { search: '?phase=d15' })
  vi.resetModules()
  try {
    const { initialSettings, scenes } = await import('./scenes')
    const shots = new Map(scenes.map((scene) => [scene.id, initialSettings(scene)]))
    for (const s of shots.values()) {
      expect(active(s.field!, 'high')).toBe(false)
      expect(s.field!.regions.every((r) => r.deck === 'low')).toBe(true)
      expect(s.field!.high.depth).toBe(0)
    }
    expect(artPreset(shots.get('CL40')!)).toBe('heavy')
    expect(shots.get('CL22')!.field!.low.coverage).toBe(100)
    expect(shots.get('CL36')!.field!.regions[0]?.kind).toBe('cloud')
    expect(shots.get('CL37')!.field!.regions.map((r) => r.kind)).toEqual(['clearing', 'clearing'])
    expect(shots.get('CL38')!.field!.regions[0]?.kind).toBe('clearing')
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})
