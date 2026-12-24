import assert from 'node:assert/strict'
import { airProfile } from '../../../src/simulation/optics/profile'
import { weather, editLayer, type Pattern } from '../../../src/simulation/clouds/weather'
import { cloudFrame, generatedFootprint } from '../../../src/simulation/clouds/field'
import { compareCrossing, moonlitKey, measureCrossing } from './measurements'

const site = airProfile(0.2, 180)
const w = weather('broken', 126, moonlitKey - 7991, site)
const edge = measureCrossing((ray, utc) => {
  const east = (1500 * ray.x) / ray.y
  const u = Math.max(0, Math.min(1, 0.5 - (east + 2159 - 0.01 * (utc - moonlitKey)) / 120))
  return Math.exp((-u * u * (3 - 2 * u)) / ray.y)
})
const sky = compareCrossing(w)
const fine = compareCrossing(w, null, 0.2, 640)
const shift = (r: typeof sky) => r.cloudy!.utc - r.clear!.utc
console.table(
  [
    ['Synthetic edge', edge],
    ['Weather seed 126', sky],
    ['Finer sweep', fine],
  ].map((pair) => {
    const r = pair[1] as typeof sky
    return {
      case: pair[0],
      emitted: r.emittedMs - moonlitKey,
      clearPeak: r.clear!.utc - moonlitKey,
      throughCloud: r.cloudy!.utc - moonlitKey,
      shiftMs: shift(r),
      clearMag: r.clear!.magnitude,
      cloudyMag: r.cloudy!.magnitude,
      beamAtClearPeak: r.clear!.fraction,
      beamAtCloudyPeak: r.cloudy!.fraction,
    }
  }),
)
assert(Math.abs(shift(edge) + 58.4) < 1 && Math.abs(edge.cloudy!.magnitude - 1.957408) < 0.01)
assert(
  Math.abs(shift(sky) - shift(fine)) < 2 &&
    Math.abs(sky.cloudy!.magnitude - fine.cloudy!.magnitude) < 0.01,
)

// Uniform horizontal area. Fixed locations avoid a dependency on the camera,
// horizon or apparent area of a cloud. Do not count the same bank twice.
const rows = []
for (const pattern of ['fair', 'banks', 'overcast', 'wisps', 'veil'] as Pattern[]) {
  const d = pattern === 'wisps' || pattern === 'veil' ? 'high' : 'low'
  for (const coverage of [0, 10, 30, 50, 70, 90, 100]) {
    let sum = 0
    const size = 128
    for (const seed of [0, 37, 918, 999999]) {
      const base = weather(pattern, seed, 0, site)
      const frame = cloudFrame(editLayer(base, d, { coverage }, 0), 0)[d]
      for (let i = 0; i < size; i++)
        for (let j = 0; j < size; j++)
          sum += generatedFootprint(frame, (i + 0.5) * 2.99 - 192, (j + 0.5) * 2.99 - 192).mask
    }
    const observed = (sum * 100) / (size ** 2 * 4)
    rows.push({ pattern, coverage, observed, delta: observed - coverage })
  }
}
console.table(rows)
console.log(
  'Worst horizontal area error (percentage points)',
  Math.max(...rows.map((x) => Math.abs(x.delta))),
)
assert(rows.every((x) => Math.abs(x.delta) < 3))
