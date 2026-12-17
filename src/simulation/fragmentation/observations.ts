// Offline only. Measure a fragmented source on the same absolute entry clock
// as its intact control. The time anchor never follows a new brightness peak.
import { comparisonEntry, type ObservedGeminid } from '../physics/observed'
import { solveThermal } from '../physics/thermalSolver'
import { referenceMaterial } from '../physics/thermal'
import { gmnPhotometry, powerToMagnitude } from '../photometry'
import { interpolate } from '../solutions/interpolation'
import { systemTrace } from './system'
import { breakupDefaults } from './settings'
import type { FragmentSettings } from './types'

export function anchorAtFirstHeight(event: ObservedGeminid) {
  const h = event.track[0]![2]
  let time = 0,
    alt = 0,
    anchor: number | undefined
  solveThermal(comparisonEntry(event), {
    onSample(s) {
      if (anchor === undefined && alt > h && s.altitudeM <= h)
        anchor = time + ((s.elapsedS - time) * (alt - h)) / (alt - s.altitudeM)
      time = s.elapsedS
      alt = s.altitudeM
    },
  })
  if (anchor === undefined) throw new Error('No common timing anchor for ' + event.code)
  return anchor
}

export interface LightPoint {
  distanceM: number
  opticalW: number
}
// Position of maximum flux on a 2 m grid, blurred with an illustrative
// Gaussian. Keep the first (leading) bin in a tie.
export function spatialReadings(points: readonly LightPoint[], sigmaM: number) {
  if (!(Number.isFinite(sigmaM) && sigmaM > 0))
    throw new RangeError('Expected positive smoothing width')
  let leader = -Infinity
  for (const p of points) if (p.opticalW > 0) leader = Math.max(leader, p.distanceM)
  if (!Number.isFinite(leader)) return null
  let flux = 0,
    weighted = 0
  const profile = new Float64Array(751)
  for (const p of points) {
    const offset = leader - p.distanceM
    if (p.opticalW <= 0 || offset > 1500) continue
    flux += p.opticalW
    weighted += p.distanceM * p.opticalW
    const lo = Math.max(0, Math.floor((offset - 5 * sigmaM) / 2)),
      hi = Math.min(profile.length - 1, Math.ceil((offset + 5 * sigmaM) / 2))
    for (let i = lo; i <= hi; i++)
      profile[i]! += p.opticalW * Math.exp(-0.5 * ((i * 2 - offset) / sigmaM) ** 2)
  }
  let best = 0
  for (let i = 1; i < profile.length; i++) if (profile[i]! > profile[best]!) best = i
  return { leader, centroid: weighted / flux, brightest: leader - best * 2, flux }
}
export const observationCases = {
  intact: { ...breakupDefaults('split'), trigger: 'time', threshold: 1000 },
  split: breakupDefaults('split'),
  dust: breakupDefaults('dust'),
  erosion: breakupDefaults('erosion'),
  combined: breakupDefaults('combined'),
} satisfies Record<string, FragmentSettings>

export function assessVideo(
  event: ObservedGeminid,
  settings: FragmentSettings,
  anchorS: number,
  exposureMs = 0,
  sigmaM = 50,
) {
  if (!(Number.isFinite(exposureMs) && exposureMs >= 0 && exposureMs <= 100))
    throw new RangeError('Use an exposure from 0 to 100 ms')
  const entry = comparisonEntry(event)
  const data = systemTrace(entry, referenceMaterial, 3000, settings, gmnPhotometry, false)
  if (data.termination === 'step-limit' || data.termination === 'time-limit')
    throw new Error('Incomplete event ' + event.code)
  const tracks = data.layout.branches.map((b) =>
    interpolate(
      {
        entry,
        photometry: gmnPhotometry,
        light: b.light,
        stride: data.stride,
        knots: data.knots.subarray(b.offset, b.offset + b.length),
      },
      b.multiplicity,
      b.termination === 'split' || b.termination === 'release',
    ),
  )
  function sources(ms: number) {
    const result: LightPoint[] = []
    for (const track of tracks) {
      const sample = track.locate(ms)
      if (sample && sample.opticalW > 0) result.push(sample)
    }
    return result
  }
  // Relative lengths in the video fixture are zero at the first position.
  const at = (t: number) => spatialReadings(sources((anchorS + t) * 1000), sigmaM)
  const origin = at(0)
  const errors = { leader: 0, centroid: 0, brightest: 0 }
  let matched = 0
  for (const [seconds, meters] of event.track.slice(1)) {
    const loc = at(seconds)
    if (!loc || !origin) continue
    matched++
    for (const key of ['leader', 'centroid', 'brightest'] as const)
      errors[key] += (loc[key] - origin[key] - meters) ** 2
  }
  const station = new Map<number, { squared: number; matched: number; total: number }>()
  const n = Math.max(1, Math.ceil(exposureMs / 0.5))
  for (const [i, [time, mag]] of event.light.entries()) {
    const index = event.lightStation?.[i] ?? 0
    const stats = station.get(index) ?? { squared: 0, matched: 0, total: 0 }
    station.set(index, stats)
    stats.total++
    let sum = 0
    for (let j = 0; j < n; j++) {
      const points = sources((time + anchorS) * 1000 + exposureMs * ((j + 0.5) / n - 0.5))
      if (!points.length) continue
      let front = -Infinity
      for (const p of points) front = Math.max(front, p.distanceM)
      for (const p of points) if (front - p.distanceM <= 1500) sum += p.opticalW
    }
    if (sum > 0) {
      stats.squared += (powerToMagnitude(sum / n, gmnPhotometry) - mag) ** 2
      stats.matched++
    }
  }
  const rms = (sum: number, count: number, total: number) =>
    count && count === total ? Math.sqrt(sum / count) : null
  const samples = [...station.values()]
  const sum = (field: 'matched' | 'squared') => samples.reduce((a, b) => a + b[field], 0)
  const trackN = event.track.length - 1
  const peak = data.light.peak!
  const [obsTime, obsMag] = event.light.reduce((a, b) => (a[1] <= b[1] ? a : b))
  return {
    id: event.code,
    events: data.layout.events.length,
    delayMs: 1000 * (peak.elapsedS - anchorS - obsTime),
    deltaMag: peak.absoluteMag - obsMag,
    widthMs: data.light.fwhmS === null ? null : data.light.fwhmS * 1000,
    observedWidthMs: event.fwhmS * 1000,
    energyMs: 1000 * (data.light.energy95S! - data.light.energy05S!),
    joules: data.light.opticalJ,
    lightMatches: sum('matched'),
    trackMatches: matched,
    lightRms: rms(sum('squared'), sum('matched'), event.light.length),
    stationRms: samples.map((s) => rms(s.squared, s.matched, s.total)),
    leadRms: rms(errors.leader, matched, trackN),
    centroidRms: rms(errors.centroid, matched, trackN),
    brightRms: rms(errors.brightest, matched, trackN),
  }
}
