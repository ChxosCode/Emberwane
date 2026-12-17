// Offline comparison of the instantaneous solver, angular grid and exposed
// renderer input. All source directions remain in the observer's ENU frame.
import assert from 'node:assert/strict'
import { observeAt } from '../../astronomy/observation'
import { wrapDegrees } from '../../astronomy/frames'
import { exposurePresets } from '../appearance'
import { site, observer, small, flights } from './examples'
import { defaultConditions, environment, luminance, ZERO_LUX } from '../visibility/environment'
import {
  createFlashField,
  defaultFlash,
  fastScatter,
  fieldAt,
  referenceScatter,
  sampleFlash,
  type FlashSettings,
} from './index'

const k = defaultConditions.extinction,
  siteM = site.elevationM
const base: FlashSettings = { ...defaultFlash, mode: 'physical' }
const draw = createFlashField()
const round = (n: number) => Number(n.toPrecision(5))
const read = (s: typeof flights.trial, t = s.peakMs) => sampleFlash(s, t, observer, base, k)
const dark = environment(observeAt({ site, epochUtcMs: small.utcMs }, 0))
console.log(
  'Chicago at intrinsic peak • no terrain mask • instantaneous, V-equivalent, all branches',
)
console.table(
  Object.entries(flights).map(([name, s]) => {
    const v = read(s),
      d = v.direction!
    const sky = (offset: number) => {
      const p = { azimuthDeg: wrapDegrees(d.azimuthDeg + offset), altitudeDeg: 40 }
      const added = referenceScatter(v.sources, p, base, k, siteM)
      return round((100 * added) / luminance(dark.sample(p).skyMag))
    }
    const field = draw(v.sources, base, k, siteM)!
    const pixels = field.rgba.slice()
    assert.equal(draw(v.sources, defaultFlash, k, siteM), null)
    assert.equal(draw(v.sources, base, 0, siteM), null)
    const blocked = sampleFlash(s, s.peakMs, observer, base, k, undefined, null, () => true)
    assert.equal(blocked.normalLux, 0)
    assert.deepEqual(v.sources, blocked.sources)
    const earlier = read(s, s.peakMs - 40)
    draw(earlier.sources, base, 0.45, siteM)
    const replay = draw(read(s).sources, base, k, siteM)!
    assert.deepEqual(replay.rgba, pixels)
    assert.equal(draw(read(s, s.endMs + 1).sources, base, k, siteM), null)
    return {
      name,
      utc: new Date(s.peakMs).toISOString().slice(11, -1),
      opticalW: round(v.opticalW),
      receivedV: round(-2.5 * Math.log10(v.normalLux / ZERO_LUX)),
      normalMicroLux: round(v.normalLux * 1e6),
      groundMicroLux: round(v.horizontalLux * 1e6),
      towardPct: sky(0),
      sidePct: sky(90),
      awayPct: sky(180),
    }
  }),
)

console.log(
  'Max relative error vs independent chord integration • 3 intact peaks × 7 elevations × 9 azimuths',
)
const atmospheres: [string, number, FlashSettings][] = [
  ['clear', 0.12, base],
  ['typical', 0.2, base],
  ['hazy', 0.45, base],
  ['forward', 0.2, { ...base, aerosolShare: 1, directionality: 0.85 }],
  ['molecular', 0.2, { ...base, aerosolShare: 0 }],
]
console.table(
  atmospheres.map(([name, extinction, settings]) => {
    let probe = 0,
      grid = 0
    for (const s of [flights.reference, flights.bright, flights.trial]) {
      const v = read(s),
        field = draw(v.sources, settings, extinction, siteM)!
      for (const alt of [0, 1.5, 10, 25, v.direction!.altitudeDeg, 68, 90])
        for (const delta of [0, 1.25, 6.5, 17, 43, 90, 137, 180, 359.9]) {
          const p = { azimuthDeg: wrapDegrees(v.direction!.azimuthDeg + delta), altitudeDeg: alt }
          const ref = referenceScatter(v.sources, p, settings, extinction, siteM)
          probe = Math.max(
            probe,
            Math.abs(fastScatter(v.sources, p, settings, extinction, siteM) / ref - 1),
          )
          grid = Math.max(grid, Math.abs(fieldAt(field, p) / ref - 1))
        }
    }
    assert(probe < 0.05 && grid < 0.05, name + ' failed: ' + probe + ', ' + grid)
    return { name, probePct: round(100 * probe), gridPct: round(100 * grid) }
  }),
)

console.log(
  'Same incident field, 40° elevation opposite the 1 kg trial • background conditions only',
)
const v = read(flights.trial)
const away = { azimuthDeg: wrapDegrees(v.direction!.azimuthDeg + 180), altitudeDeg: 40 }
const added = referenceScatter(v.sources, away, base, k, siteM)
console.table(
  [
    ['dark', 2026, 21.7],
    ['urban', 2026, 17],
    ['moonlit', 2024, 21.7],
  ].map(([name, year, mag]) => {
    const sky = observeAt({ site, epochUtcMs: Date.UTC(Number(year), 11, 14, 8) }, 0)
    const bg = environment(sky, { ...defaultConditions, skyMag: Number(mag) }).sample(away).skyMag
    return {
      name,
      backgroundMag: round(bg),
      addedMicroCdM2: round(added * 1e6),
      increasePct: round((100 * added) / luminance(bg)),
    }
  }),
)

console.log(
  'Source + 50 ms tapered shutter + whole sky • 10 warmups, 100 changing frames around peak, excluding GPU and UI',
)
console.table(
  Object.entries(flights).map(([name, s]) => {
    const times: number[] = []
    let count = 0,
      maxDiff = 0,
      bytes = 0
    for (let i = -10; i < 100; i++) {
      const t = s.peakMs + 2 * (i - 50)
      const start = performance.now()
      const sampled = sampleFlash(s, t, observer, base, k, exposurePresets.observation)
      const field = draw(sampled.sources, base, k, siteM)
      const elapsed = performance.now() - start
      if (i < 0 || !field) continue
      times.push(elapsed)
      bytes = field.rgba.byteLength
      count = Math.max(count, sampled.sources.length)
      // Include the cost of clustering in the error, not in the exact probe.
      if (i % 10 === 0)
        for (const dir of [sampled.direction!, away, { azimuthDeg: 0, altitudeDeg: 2 }]) {
          const ref = fastScatter(sampled.sources, dir, base, k, siteM)
          if (ref > 1e-14) maxDiff = Math.max(maxDiff, Math.abs(fieldAt(field, dir) / ref - 1))
        }
    }
    assert(times.length > 0 && maxDiff < 0.05)
    times.sort((a, b) => a - b)
    const quantile = (q: number) => round(times[Math.floor(q * times.length)]!)
    return {
      name,
      bytes,
      maxSources: count,
      fieldErrorPct: round(100 * maxDiff),
      medianMs: quantile(0.5),
      p95Ms: quantile(0.95),
    }
  }),
)
