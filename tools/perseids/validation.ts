import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { WGS84 } from '../../src/astronomy/earth'
import { DEG } from '../../src/astronomy/frames'
import { createArrivals, ENTRY_KM, type Entry } from '../../src/simulation/arrivals'
import { lightProfile } from '../../src/simulation/flights/calibration'
import {
  createFlight,
  intensityFromMagnitude,
  type Flight,
} from '../../src/simulation/flights/model'
import { perseidCalibration as fit } from '../../src/simulation/flights/perseidCalibration'
import { prepareShower } from '../../src/simulation/showers'
import { perseidDefinition as per } from '../../src/simulation/showers/perseidDefinition'
import rules from '../../docs/perseids/flight-protocol.json'
import sources from '../../docs/perseids/flight-sources.json'

export type Observation = readonly [
  magnitude: number,
  beginKm: number,
  peakKm: number,
  endKm: number,
  fraction: number,
  durationS: number,
  angleDeg: number,
  initialKmS: number,
  geocentricKmS: number,
]
type Measurements = readonly [
  beginKm: number,
  peakKm: number,
  endKm: number,
  fraction: number,
  durationMs: number,
]
export const metrics = ['beginKm', 'peakKm', 'endKm', 'fraction', 'durationMs'] as const
const [bright, intermediate, ordinary, faint] = rules.primaryMagnitudeEdges as [
  number,
  number,
  number,
  number,
]

export function checkProtocol() {
  const digest = createHash('sha256')
    .update(readFileSync('src/simulation/flights/perseidCalibration.ts'))
    .digest('hex')
  if (
    digest !== rules.calibrationSha256 ||
    per.calibrationVersion !== rules.calibrationVersion ||
    rules.trainingYears.includes(rules.validationYear) ||
    sources.files
      .filter((s) => s.role === 'training')
      .map((s) => s.year)
      .join() !== rules.trainingYears.join()
  ) {
    throw new Error('Calibration or training seasons differ from the frozen flight protocol')
  }
  return digest
}

// Linear interpolation of inclusive ranks, as in the Python training report.
function quantiles(values: number[]) {
  if (!values.length || !values.every(Number.isFinite))
    throw new Error('Missing or nonfinite validation data')
  values.sort((a, b) => a - b)
  return [0.1, 0.5, 0.9].map((p) => {
    const rank = p * (values.length - 1),
      i = Math.floor(rank)
    return values[i]! + (values[Math.ceil(rank)]! - values[i]!) * (rank - i)
  })
}

function summarize(group: Measurements[]) {
  return metrics.map((_, i) => quantiles(group.map((row) => row[i]!)))
}

export function passes(errors: readonly number[]) {
  return (
    errors.length === metrics.length &&
    errors.every(
      (error, i) =>
        Math.abs(error) <=
        (i === 4
          ? rules.relativeDurationTolerance
          : i === 3
            ? rules.heightFractionTolerance
            : rules.heightToleranceKm),
    )
  )
}

const conditional = prepareShower({
  ...per,
  models: { ...per.models, empirical: { ...fit, magnitudeSigma: 0 } },
})
const epoch = Date.UTC(2026, 7, 13, 8)
const sky = createArrivals(837294, per)
const prototype = sky.between(epoch, epoch + 100)[0]!

function measurements(f: Flight): Measurements {
  const { beginHeightKm: b, peakHeightKm: p, endHeightKm: e } = f
  return [b, p, e, (b - p) / (b - e), f.endMs - f.onsetMs]
}

// The observed optical peak only selects geometry. Neither measured heights
// nor observed durations drive this flight. Velocity is held constant.
export function match(row: Observation, ordinal: number) {
  const [mag, b, p, e, f, seconds, angle, speed, geo] = row
  const massMg =
    1000 *
    10 **
      ((fit.magnitudeIntercept - fit.speedCoefficient * Math.log10(speed) - mag) /
        fit.massCoefficient)
  const observed: Measurements = [b, p, e, f, 1000 * seconds]
  const trials: Measurements[] = []
  const supported =
    massMg >= fit.massMg[0] &&
    massMg <= fit.massMg[1] &&
    geo >= fit.geocentricKmS[0] &&
    geo <= fit.geocentricKmS[1] &&
    p < fit.maxHeightKm
  if (supported) {
    const base = {
      ...prototype,
      massMg,
      entryAngleDeg: angle,
      relativeKmS: speed,
      geocentricKmS: geo,
      positionEcefKm: { x: WGS84.equatorialRadiusKm + ENTRY_KM, y: 0, z: 0 },
      velocityEcefKmS: {
        x: -speed * Math.sin(angle * DEG),
        y: speed * Math.cos(angle * DEG),
        z: 0,
      },
    }
    for (let i = 0; i < rules.trialsPerObservation; i++) {
      const flight = createFlight(
        { ...base, id: [rules.seedPrefix, ordinal, i].join('.') },
        conditional,
      )
      if (flight && !flight.grazing) trials.push(measurements(flight))
    }
  }
  return { mag, angle, observed, trials, supported }
}

type Matched = ReturnType<typeof match>
function compare(rows: Matched[], primary = false) {
  const paired = rows.filter((r) => r.trials.length === rules.trialsPerObservation)
  const counts = {
    accepted: rows.length,
    unsupported: rows.filter((r) => !r.supported).length,
    matched: paired.length,
  }
  if (!paired.length) return { ...counts, medianErrors: undefined, pass: primary ? false : null }
  const observed = summarize(paired.map((r) => r.observed))
  const modeled = summarize(paired.flatMap((r) => r.trials))
  const errors = modeled.map((q, i) => {
    const reference = observed[i]![1]!
    const delta = q[1]! - reference
    return i === 4 ? delta / reference : delta
  })
  return {
    ...counts,
    observed,
    modeled,
    medianErrors: errors,
    pass: primary
      ? paired.length >= rules.minimumMatchedCount &&
        paired.length === counts.accepted - counts.unsupported &&
        passes(errors)
      : null,
  }
}

export function validateGeometry(rows: Observation[]) {
  const matched = rows.map(match)
  const bins = rules.primaryMagnitudeEdges.slice(1).map((high, i) => {
    const low = rules.primaryMagnitudeEdges[i]!
    const group = matched.filter(
      (r) => r.mag >= low && r.mag < high && r.angle >= rules.minimumAngleDeg,
    )
    return {
      low,
      high,
      ...compare(group, true),
      byAngle: [15, 30, 45, 60].map((lo, j) => ({
        from: lo,
        ...compare(group.filter((r) => r.angle >= lo && (j === 3 || r.angle < lo + 15))),
      })),
    }
  })
  return {
    accepted: rows.length,
    bins,
    pass: bins.every((b) => b.pass),
    clipped: compare(matched.filter((r) => r.observed[0] >= fit.maxHeightKm)),
    peakOutside: matched.filter((r) => r.observed[1] >= fit.maxHeightKm).length,
    shallow: compare(matched.filter((r) => r.angle < rules.minimumAngleDeg)),
    exceptional: compare(matched.filter((r) => r.mag < bright)),
    faint: compare(matched.filter((r) => r.mag >= faint)),
    uncensored: compare(
      matched.filter(
        (r) =>
          r.mag >= bright &&
          r.mag < faint &&
          r.angle >= rules.minimumAngleDeg &&
          r.observed[0] < fit.maxHeightKm,
      ),
    ),
  }
}

function audit(entries: Entry[]) {
  let dark = 0,
    grazers = 0,
    upper = 0,
    rolled = 0,
    fractionClips = 0,
    short = 0
  const reductions: number[] = []
  const full: Measurements[] = []
  for (const entry of entries) {
    const profile = lightProfile(entry, fit, per.populations[0]!.mass.index)
    const { begin, peak, end } = profile
    const fraction = (begin - peak) / (begin - end)
    const width = fit.onsetRolloffKm!
    if (begin > fit.maxHeightKm - width) rolled++
    if (begin >= fit.maxHeightKm - width / Math.E) upper++
    if (fraction <= 0.1 + 1e-12 || fraction >= 0.93 - 1e-12) fractionClips++
    if (begin - end <= 2 + 1e-12) short++
    const flight = createFlight(entry, per)
    if (!flight) {
      dark++
      continue
    }
    if (flight.grazing) grazers++
    else full.push(measurements(flight))
    const depth = Math.max(0, Math.min(1, (begin - flight.peakHeightKm) / (begin - peak)))
    const unguarded = intensityFromMagnitude(profile.magnitude) * depth ** 2 * (3 - 2 * depth)
    const upperJ = (1210 * flight.peakIntensity * (flight.endMs - flight.onsetMs)) / 2000
    if (
      !Number.isFinite(upperJ) ||
      upperJ <= 0 ||
      upperJ > 0.025 * entry.massMg * entry.relativeKmS ** 2 * (1 + 1e-10)
    )
      throw new Error('Invalid energy for ' + entry.id)
    if (flight.peakIntensity < unguarded * (1 - 1e-10))
      reductions.push(2.5 * Math.log10(unguarded / flight.peakIntensity))
  }
  return {
    entries: entries.length,
    dark,
    grazers,
    rolled,
    rawOnsetAboveCeiling: upper,
    peakFractionClips: fractionClips,
    minimumSpan: short,
    guarded: reductions.length,
    dimmingMag: reductions.length ? quantiles(reductions) : null,
    complete: full.length,
    modeled: full.length ? summarize(full) : null,
  }
}

export function seededAudit() {
  // Sample all particles over Earth, before any site, horizon, visibility or mass cuts.
  const entries = sky.between(epoch, epoch + 20_000)
  const original = entries.map(
    (e) => lightProfile(e, fit, per.populations[0]!.mass.index).magnitude,
  )
  return {
    seed: sky.seed,
    fromUtc: new Date(epoch).toISOString(),
    seconds: 20,
    all: audit(entries),
    byAngle: [0, 5, 15, 30, 60].map((lo, i) => ({
      from: lo,
      ...audit(
        entries.filter((e) => e.entryAngleDeg >= lo && e.entryAngleDeg < [5, 15, 30, 60, 91][i]!),
      ),
    })),
    byMagnitude: [-Infinity, bright, intermediate, ordinary, faint, 4].map((lo, i) => ({
      from: Number.isFinite(lo) ? lo : null,
      ...audit(
        entries.filter(
          (_, j) =>
            original[j]! >= lo &&
            original[j]! < [bright, intermediate, ordinary, faint, 4, Infinity][i]!,
        ),
      ),
    })),
  }
}
