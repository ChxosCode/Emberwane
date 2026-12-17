import { createArrivals, entryRegion, type Entry } from '../../src/simulation/arrivals'
import { WGS84 } from '../../src/astronomy/earth'
import { DEG } from '../../src/astronomy/frames'
import { breakupDefaults } from '../../src/simulation/fragmentation/settings'
import { systemTrace } from '../../src/simulation/fragmentation/system'
import {
  analyzeLight,
  camoPhotometry,
  constantPhotometry,
  gmnPhotometry,
  type LightPoint,
  type LightSummary,
  type Photometry,
} from '../../src/simulation/photometry'
import {
  referenceMaterial,
  referenceBody,
  ablationFromS2Km2,
  solveEntry,
  solveThermal,
  type EntryInput,
  type Termination,
} from '../../src/simulation/physics'
import { solveThermalMotion } from '../../src/simulation/physics/thermalSolver'
import { quantile } from '../../src/simulation/physics/sensitivity'
import { empiricalSolution, solveMotion } from '../../src/simulation/solutions'
import { motionStride } from '../../src/simulation/solutions/types'
import { perseidDefinition as per } from '../../src/simulation/showers/perseidDefinition'

export const start = Date.UTC(2026, 7, 13, 8)
const region = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
export function minute(seed: number) {
  return createArrivals(seed, per).between(start, start + 60_000, region)
}

// Match the compact solver for an offline density change. Leave the original
// particle and its assigned physical material untouched.
function porousTrace(entry: Entry) {
  const knots: number[] = []
  const result = solveThermalMotion(
    entry,
    (s, d, v, w) => {
      knots.push(s, d, v, w)
    },
    { ...referenceMaterial, bulkDensityKgM3: 365 },
  )
  return { ...result, knots }
}

export function optical(light: LightSummary | undefined) {
  const peak = light?.peak
  return {
    magnitude: peak?.absoluteMag ?? null,
    peakKm: peak ? peak.altitudeM / 1000 : null,
    peakMs: peak ? peak.elapsedS * 1000 : null,
    fwhmMs: light?.fwhmS == null ? null : light.fwhmS * 1000,
    // A complete flight below the threshold contributes zero time. A clipped
    // interval gives only a lower bound and is flagged separately.
    aboveMs: light?.intervals.reduce((sum, r) => sum + 1000 * (r.endS - r.startS), 0) ?? 0,
    opticalJ: light?.opticalJ ?? 0,
  }
}

function atPeak(entry: Entry, light: LightSummary | undefined, knots?: ArrayLike<number>) {
  const time = light?.peak?.elapsedS
  if (time === undefined) return { speedKmS: null, lagM: null, decelerationKmS2: null }
  if (!knots) return { speedKmS: entry.relativeKmS, lagM: 0, decelerationKmS2: 0 }
  let b = motionStride
  while (b + motionStride < knots.length && knots[b]! < time) b += motionStride
  const a = b - motionStride
  const dt = knots[b]! - knots[a]!
  const weight = (time - knots[a]!) / dt
  const at = (i: number) => knots[a + i]! + weight * (knots[b + i]! - knots[a + i]!)
  return {
    speedKmS: at(2) / 1000,
    lagM: Math.max(0, entry.relativeKmS * 1000 * time - at(1)),
    decelerationKmS2: (knots[a + 2]! - knots[b + 2]!) / dt / 1000,
  }
}

function complete(id: string, termination: Termination) {
  if (termination === 'time-limit' || termination === 'step-limit')
    throw new Error('Incomplete solution for ' + id + ' (' + termination + ')')
}

export const models = ['empirical', 'classical', 'thermal', 'porous'] as const
type Model = (typeof models)[number]
export function measure(entry: Entry, model: Model) {
  const trace =
    model === 'empirical'
      ? null
      : model === 'porous'
        ? porousTrace(entry)
        : solveMotion(entry, model)
  if (trace) complete(entry.id, trace.termination)
  const light = trace ? trace.light : empiricalSolution(entry, per)?.light
  return {
    termination: trace?.termination ?? (light ? 'extinction' : 'dark'),
    reached: !!light?.intervals.length,
    clipped: !!light?.intervals.some((r) => r.clippedStart || r.clippedEnd),
    values: {
      ...optical(light),
      ...atPeak(entry, light, trace?.knots),
      // Compact knots end with speed (m/s) and power (W). Empirical has no
      // numerical stop, just the same constant speed through extinction.
      finalKmS: trace
        ? trace.knots[trace.knots.length - 2]! / 1000
        : light
          ? entry.relativeKmS
          : null,
    },
  }
}

type Result = ReturnType<typeof measure>
export function pair(entry: Entry) {
  return { entry, samples: models.map((m) => measure(entry, m)) }
}

// Report sample size per metric. Never coerce a missing peak or a clipped
// half-maximum width to zero. Subtract before computing paired quantiles.
export function distribution(rows: Result[], baseline?: Result[]) {
  const fields = Object.keys(rows[0]!.values) as (keyof Result['values'])[]
  return Object.fromEntries(
    fields.map((key) => {
      const values: number[] = []
      for (const [i, row] of rows.entries()) {
        const value = row.values[key],
          reference = baseline ? baseline[i]!.values[key] : 0
        if (value !== null && reference !== null) values.push(value - reference)
      }
      if (!values.every(Number.isFinite)) throw new Error('Nonfinite metric ' + key)
      return [
        key,
        values.length ? [values.length, ...[0.1, 0.5, 0.9].map((p) => quantile(values, p))] : [0],
      ]
    }),
  )
}

export function summarize(pairs: ReturnType<typeof pair>[]) {
  const empirical = pairs.map((p) => p.samples[0]!)
  return Object.fromEntries(
    models.map((model, i) => {
      const rows = pairs.map((p) => p.samples[i]!)
      const terminations: Record<string, number> = {}
      for (const row of rows)
        terminations[row.termination] = (terminations[row.termination] ?? 0) + 1
      return [
        model,
        {
          terminations,
          reached: rows.filter((r) => r.reached).length,
          clipped: rows.filter((r) => r.clipped).length,
          reachedInBoth: rows.filter((r, j) => r.reached && empirical[j]!.reached).length,
          absolute: distribution(rows),
          ...(i ? { minusEmpirical: distribution(rows, empirical) } : {}),
        },
      ]
    }),
  )
}

export function population() {
  const pairs = Array.from({ length: 100 }, (_, i) => minute(i + 1))
    .flat()
    .map(pair)
  return {
    count: pairs.length,
    all: summarize(pairs),
    belowPointTwoMg: summarize(pairs.filter((p) => p.entry.massMg < 0.2)),
    atLeastPointTwoMg: summarize(pairs.filter((p) => p.entry.massMg >= 0.2)),
  }
}

// A synthetic equatorial chord. Only the incident fields consumed by the
// physics API are supplied, so an observational comparison has no fake radiant.
export function chord(massMg: number, elevationDeg: number, speedKmS: number): EntryInput {
  return {
    id: ['diagnostic', massMg, elevationDeg, speedKmS].join('/'),
    massMg,
    utcMs: start,
    positionEcefKm: { x: WGS84.equatorialRadiusKm + 120, y: 0, z: 0 },
    velocityEcefKmS: {
      x: -speedKmS * Math.sin(elevationDeg * DEG),
      y: speedKmS * Math.cos(elevationDeg * DEG),
      z: 0,
    },
  }
}

function classical(entry: EntryInput, density: number, ablation = referenceBody.ablationS2M2) {
  const points: LightPoint[] = []
  let initial = 0
  const solution = solveEntry(entry, {
    body: { ...referenceBody, bulkDensityKgM3: density, ablationS2M2: ablation },
    onSample(s) {
      if (s.elapsedS === 0) initial = s.kineticJ
      points.push({
        elapsedS: s.elapsedS,
        altitudeM: s.altitudeM,
        opticalJ: gmnPhotometry.efficiency * (initial - s.kineticJ),
        opticalW: gmnPhotometry.efficiency * s.dissipationW,
      })
    },
  })
  complete(entry.id, solution.termination)
  return analyzeLight(points, gmnPhotometry, 6.5)
}
function thermal(
  entry: EntryInput,
  density: number,
  overrides: Partial<typeof referenceMaterial> = {},
  surfaceMassFraction = 1,
  photometry: Photometry = gmnPhotometry,
) {
  const solution = solveThermal(entry, {
    material: { ...referenceMaterial, bulkDensityKgM3: density, ...overrides },
    surfaceMassFraction,
    photometry,
  })
  complete(entry.id, solution.termination)
  return solution
}

export function sensitivity() {
  // A constant entry shape and speed isolate each control, with small, medium
  // and large particles spanning the main light-curve regimes.
  return [0.022, 1, 100].map((massMg) => {
    const entry = chord(massMg, 50, 60)
    const density = [200, 230, 365, 600, 900, 2000].map((rho) => ({
      rho,
      classical: optical(classical(entry, rho)),
      thermal: optical(thermal(entry, rho).light),
    }))
    const camo = thermal(entry, 2000, {}, 1, camoPhotometry)
    const erosion = systemTrace(
      entry,
      referenceMaterial,
      3000,
      breakupDefaults('erosion'),
      gmnPhotometry,
      true,
    )
    complete(entry.id, erosion.termination)
    return {
      massMg,
      density,
      heatTransfer: [0.3, 0.7].map((x) => ({
        x,
        ...optical(thermal(entry, 2000, { heatTransfer: x }).light),
      })),
      heatMJkg: [4, 8].map((x) => ({
        x,
        ...optical(thermal(entry, 2000, { heatOfAblationJKg: x * 1e6 }).light),
      })),
      ablationS2Km2: [0.005, 0.02].map((x) => ({
        x,
        ...optical(classical(entry, 2000, ablationFromS2Km2(x))),
      })),
      efficiency: [0.0035, 0.014].map((x) => ({
        x,
        ...optical(thermal(entry, 2000, {}, 1, constantPhotometry(x)).light),
      })),
      camo: { ...optical(camo.light), extrapolated: camo.final.usedExtrapolation },
      twoZone: { ...optical(thermal(entry, 2000, {}, 0.1).light), surfaceMassFraction: 0.1 },
      erosion: {
        ...optical(erosion.light),
        releasedKg: erosion.layout.events.reduce((sum, r) => sum + r.releasedKg, 0),
      },
    }
  })
}

export function compareModels(entry: EntryInput) {
  return [classical(entry, 2000), thermal(entry, 2000).light, thermal(entry, 365).light].map(
    (light) => {
      if (!light.peak) throw new Error('Missing comparison peak for ' + entry.id)
      return {
        ...optical(light),
        clipped: light.intervals.some((r) => r.clippedStart || r.clippedEnd),
      }
    },
  )
}
