// Offline assessment of uncurated generated skies, independent of camera, terrain
// and quality profile. Run with node tools/visual/clouds/assessArtWeather.ts.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { cloudFrame, cloudTransmission } from '../../../src/simulation/clouds/field.ts'
import { defaultStructure } from '../../../src/simulation/clouds/morphology.ts'
import { weather, type Weather } from '../../../src/simulation/clouds/weather.ts'
import {
  artPresets,
  artRanges,
  initializeArtWeather,
  setArtWeather,
  type ArtValues,
} from './artWeather.ts'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
const columns = 48,
  rows = 16,
  size = columns * rows
const floor = Math.sin((20 * Math.PI) / 180)
const rays = Array.from({ length: size }, (_, i) => {
  const y = (Math.floor(i / columns) + 0.5) / rows
  const angle = (((i % columns) + 0.5) * 2 * Math.PI) / columns
  const r = Math.sqrt(1 - y * y)
  return { x: r * Math.sin(angle), y, z: -r * Math.cos(angle) }
})

// Four-neighbor connectivity on a grid uniform in azimuth and sin(altitude).
// Wrap the north seam and exclude centers below 20° when judging usable gaps.
// This describes sampled connected area, not a guaranteed circular aperture.
function sample(w: Weather, at: number) {
  const frame = cloudFrame(w, at)
  const grid = new Uint8Array(size)
  let open = 0
  for (const [i, r] of rays.entries()) {
    const direct = cloudTransmission(frame, r, Infinity, 32)
    assert(Number.isFinite(direct) && direct >= 0 && direct <= 1)
    if (direct < 0.95) continue
    open++
    if (r.y >= floor) grid[i] = 1
  }
  let largest = 0
  const stack: number[] = []
  function take(i: number) {
    if (grid[i]) {
      stack.push(i)
      grid[i] = 0
    }
  }
  for (let i = 0; i < size; i++) {
    take(i)
    let count = 0
    while (stack.length) {
      const k = stack.pop()!
      count++
      take(k - columns)
      take(k + columns)
      take(k % columns === 0 ? k + columns - 1 : k - 1)
      take(k % columns === columns - 1 ? k - columns + 1 : k + 1)
    }
    largest = Math.max(largest, count)
  }
  return { open, largest }
}

const seeds = Array.from({ length: 16 }, (_, i) => (Math.imul(i + 1, 0x9e3779b1) >>> 0) % 1000000)
const seconds = [0, 60, 120, 180, 240, 300]
const configs: Record<string, ArtValues> = { ...artPresets }
for (const scale of [artRanges.scale[1], artRanges.scale[2]]) {
  for (const development of [0, 100])
    configs['heavy-' + scale + '-' + development] = { ...artPresets.heavy, scale, development }
}

const results = []
const rowsForConsole = []
for (const model of ['current', 'revived', 'evolved'] as const) {
  for (const [preset, controls] of Object.entries(configs)) {
    const snapshots: (ReturnType<typeof sample> & { seed: number; elapsed: number })[] = []
    let longestRun = 0
    for (const seed of seeds) {
      const s = {
        field: weather('fair', seed, 0, { radius: 6371.18 }),
        structure: { low: defaultStructure(), high: defaultStructure() },
      }
      initializeArtWeather(s, 'CL02')
      setArtWeather(s, controls, 0)
      const field: Weather = {
        ...s.field,
        ...(model !== 'current' && { artistic: model }),
        morphology: {
          version: 1,
          generator: model === 'current' ? 'specialized' : 'sculpted',
          ...s.structure,
        },
      }
      let run = 0
      for (const elapsed of seconds) {
        const shot = sample(field, elapsed * 1000)
        if (preset === 'clear') assert.equal(shot.open, size)
        snapshots.push({ seed, elapsed, ...shot })
        run = shot.largest / size < 0.01 ? run + 1 : 0
        longestRun = Math.max(longestRun, run)
      }
    }
    const mean = (key: 'open' | 'largest') =>
      (100 * snapshots.reduce((sum, s) => sum + s[key], 0)) / size / snapshots.length
    const summary = {
      model,
      preset,
      clearPercent: mean('open'),
      meanLargestPercent: mean('largest'),
      noClear: snapshots.filter((s) => s.open === 0).length,
      belowOnePercent: snapshots.filter((s) => s.largest / size < 0.01).length,
      longestRun,
    }
    results.push({ ...summary, snapshots })
    rowsForConsole.push({
      ...summary,
      clearPercent: +summary.clearPercent.toFixed(1),
      meanLargestPercent: +summary.meanLargestPercent.toFixed(1),
    })
  }
}
console.table(rowsForConsole)
if (values.out)
  writeFileSync(
    values.out,
    JSON.stringify(
      {
        method:
          'Counts use 48 × 16 equal area sky directions with 32 integration steps, no terrain or local placements. Open means transmission >= 95%. Largest counts adjacent open rays centered above 20° altitude. Percentages use the whole hemisphere as denominator. A run counts consecutive sampled minutes with largest < 1% and does not measure continuous duration.',
        columns,
        rows,
        seeds,
        seconds,
        configs,
        results,
      },
      null,
      2,
    ),
    { flag: 'wx' },
  )
