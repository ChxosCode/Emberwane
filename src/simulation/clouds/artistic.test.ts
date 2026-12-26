import { expect, it } from 'vitest'
import { cloudFrame, densityAt, generatedFootprint, opticalDepth } from './field'
import { defaultStructure } from './morphology'
import { editLayer, movement, placeRegion, weather, type Weather } from './weather'

type Candidate = NonNullable<Weather['artistic']>
const candidates: Candidate[] = ['revived', 'evolved']
function daylight(artistic: Candidate): Weather {
  const w = weather('fair', 153, 0, { radius: 6371.18 })
  return {
    ...w,
    artistic,
    low: { ...w.low, coverage: 37, speed: 12, base: 1.6, thickness: 0.85, scale: 2.9, depth: 5.2 },
    morphology: {
      version: 1,
      generator: 'sculpted',
      low: defaultStructure(),
      high: defaultStructure(),
    },
  }
}

it('matches Phase A B across the low base, core and crown after wind, evolution and wrapping', () => {
  // Independently evaluated cloud.frag.glsl footprint + density with the
  // original unwrapped UVs and /255 textures at CL02 scene coordinates.
  const w = daylight('revived')
  for (const [t, x, z, level, expected] of [
    [8, 6, -2, 0.015, 0.37636977415],
    [8, 4, -3, 0.22, 1.61424675428],
    [8, -2, 8, 0.86, 1.60422921393],
    [-936, 2, 7, 0.42, 1.86756138304],
    [36000, -3, -8, 0.015, 0.30377904724],
    [36000, -8, 1, 0.66, 1.6222794104],
  ] as const) {
    expect(densityAt(cloudFrame(w, t * 1000).low, x, z, level)).toBeCloseTo(expected, 9)
  }
})

it('keeps broad distribution but changes the mass and underside of the evolved formation', () => {
  const a = cloudFrame(daylight('revived'), 8000).low
  const b = cloudFrame(daylight('evolved'), 8000).low
  let changed = 0
  const bases = []
  for (let i = 0; i < 256; i++) {
    const x = (i % 16) - 8,
      z = (i >> 4) - 8
    expect(generatedFootprint(a, x, z)).toEqual(generatedFootprint(b, x, z))
    if (Math.abs(densityAt(a, x, z, 0.22) - densityAt(b, x, z, 0.22)) > 0.05) changed++
    for (let j = 0; j < 24; j++) {
      if (densityAt(b, x, z, j / 100) > 0.1) {
        bases.push(j)
        break
      }
    }
  }
  expect(changed).toBeGreaterThan(12)
  expect(Math.max(...bases) - Math.min(...bases)).toBeGreaterThan(8)
})

it.each(candidates)(
  '%s replays, stops and translates the entire bank without sliding detail',
  (artistic) => {
    const w = daylight(artistic),
      at = 8000
    const points = (w: Weather, t: number) => {
      const l = cloudFrame(w, t).low
      return Array.from({ length: 64 }, (_, i) => densityAt(l, i % 8, (i >> 3) - 4, 0.28))
    }
    const original = points(w, at)
    expect(points(w, at + 3600000)).not.toEqual(original)
    expect(points(w, at)).toEqual(original)
    expect(points(editLayer(w, 'low', { speed: 0, evolution: 0 }, at), 1e10)).toEqual(original)
    const drift = editLayer(w, 'low', { evolution: 0 }, at)
    const later = at + 43200000
    const start = movement(drift.low, at / 1000).offset,
      end = movement(drift.low, later / 1000).offset
    const l = cloudFrame(drift, later).low
    original.forEach((value, i) => {
      expect(
        densityAt(l, (i % 8) + end.x - start.x, (i >> 3) - 4 + end.z - start.z, 0.28),
      ).toBeCloseTo(value, 8)
    })
  },
)

it.each(candidates)(
  '%s keeps local additions, prioritizes clearings and excludes the high deck',
  (artistic) => {
    const w = editLayer(daylight(artistic), 'low', { coverage: 0 }, 8000)
    const up = { x: 0, y: 1, z: 0 }
    const placed = placeRegion(placeRegion(w, 'low', 'cloud', up, 8000), 'high', 'cloud', up, 8000)
    const f = cloudFrame(placed, 8000)
    expect(opticalDepth(f.low, up)).toBeGreaterThan(0)
    expect(opticalDepth(f.high, up)).toBe(0)
    const cleared = placeRegion(placed, 'low', 'clearing', up, 8000)
    expect(opticalDepth(cloudFrame(cleared, 8000).low, up)).toBe(0)
  },
)
