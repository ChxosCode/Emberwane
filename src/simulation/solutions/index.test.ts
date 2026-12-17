import { beforeAll, describe, expect, it } from 'vitest'
import { WGS84 } from '../../astronomy/earth'
import { magnitude, subtract } from '../../astronomy/vector'
import { createArrivals, entryRegion, ENTRY_KM, type Entry } from '../arrivals'
import { createFlight, intensityAt, positionAt } from '../flights/model'
import { referenceMaterial, solveEntry, solveThermal } from '../physics'
import {
  empiricalSolution,
  numericalSolution,
  solveTrace,
  traceTransfers,
  type Experiment,
  type FlightSolution,
} from './index'

const entry = createArrivals(837294).between(
  Date.UTC(2026, 11, 14, 8, 1, 26, 533),
  Date.UTC(2026, 11, 14, 8, 1, 26, 534),
  entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150),
)[0]!
const parameters: Experiment = {
  massMg: entry.massMg,
  speedKmS: entry.relativeKmS,
  densityKgM3: 2000,
  heatMJkg: 6,
  efficiencyPercent: 0.7,
}
const empirical = empiricalSolution(entry)!
let thermal: FlightSolution, classical: FlightSolution

beforeAll(() => {
  thermal = numericalSolution(solveTrace(entry, 'thermal'))
  classical = numericalSolution(solveTrace(entry, 'classical'))
})

describe('Connected Chicago replays', () => {
  it('retains the exact empirical head and pulse while exposing a comparable 100 km light curve', () => {
    const f = createFlight(entry)!
    expect(empirical.sample(entry.utcMs)!.intensity).toBe(0)
    expect(empirical.sample(f.peakMs)!.massMg).toBeNull()
    expect(empirical.sample(f.peakMs)!.efficiency).toBeNull()
    expect(empirical.peakMs).toBe(f.peakMs)
    expect(empirical.light.opticalJ).toBeCloseTo(120.605, 2)
    expect(empirical.light.fwhmS).toBeCloseTo(0.11123, 4)
    expect(empirical.light.peak!.elapsedS).toBe((f.peakMs - entry.utcMs) / 1000)
    for (const t of [entry.utcMs, f.onsetMs - 1, f.peakMs - 47.789, f.peakMs, f.endMs]) {
      const sample = empirical.sample(t)!
      expect(sample.intensity).toBe(intensityAt(f, t))
      expect(sample.position).toEqual(positionAt(f, t))
      expect(sample.velocity).toEqual(entry.velocityEcefKmS)
    }
  })
  it('uses one UTC across solutions and keeps the physical endpoints separate from the threshold', () => {
    expect(entry.id).toBe('GEM.1.v1.837294.stream.2z03k8.1.11.0')
    expect(thermal.onsetMs).toBe(entry.utcMs)
    expect(thermal.light.intervals[0]!.startS).toBeGreaterThan(0.57)
    expect(thermal.light.intervals[0]!.endS).toBeLessThan((thermal.endMs - entry.utcMs) / 1000)
    expect(empirical.endMs).toBeLessThan(thermal.peakMs)
    expect(thermal.peakMs).toBeLessThan(classical.peakMs)
    expect(empirical.sample(thermal.peakMs)).toBeNull()
    expect(classical.sample(empirical.peakMs)!.opticalW).toBeCloseTo(182.38, 1)
    const t = thermal.sample(empirical.peakMs)!
    expect(t.opticalW).toBeCloseTo(308.2, 1)
    expect(t.temperatureK).toBeCloseTo(1601.31, 1)
    expect(t.massMg).toBeCloseTo(109.7, 2)
    expect(t.lagM).toBeCloseTo(25.26, 2)
    expect(t.coreTemperatureK).toBeNull()
    expect(classical.sample(classical.peakMs)!.temperatureK).toBeNull()
    expect(classical.maxTemperatureMs).toBeNull()
    expect(thermal.maxTemperatureMs).toBeGreaterThan(thermal.peakMs)
    expect(thermal.evaporationMs).toBeLessThan(thermal.peakMs)
    expect(thermal.sample(thermal.peakMs)!.opticalW).toBeCloseTo(1480.34, 2)
    expect(thermal.sample(thermal.peakMs)!.massMg).toBeCloseTo(48.02, 2)
    expect(classical.sample(thermal.peakMs)!.massMg).toBeCloseTo(86.09, 2)
  })
  it('returns identical independent samples in both directions, with no head past either endpoint', () => {
    for (const flight of [empirical, classical, thermal]) {
      const times = [entry.utcMs, flight.peakMs - 0.123, flight.peakMs, flight.endMs]
      const states = times.map((t) => flight.sample(t)!)
      expect(states[0]!.position).toEqual(entry.positionEcefKm)
      expect(states[2]!.intensity).toBe(flight.peakIntensity)
      for (const [i, t] of times.entries()) {
        const { position, velocity, intensity } = states[i]!
        expect(flight.sampleMotion(t)).toEqual({ position, velocity, intensity })
      }
      for (const t of [entry.utcMs - 0.01, flight.endMs + 0.01, NaN, Infinity]) {
        expect(flight.sample(t)).toBeNull()
        expect(flight.sampleMotion(t)).toBeNull()
      }
      expect(times.reverse().map((t) => flight.sample(t))).toEqual(states.reverse())
    }
  })
  it('retains the earliest accepted maximum deceleration for both numerical models', () => {
    expect(empirical.maxDecelerationMs).toBeNull()
    for (const [flight, solver] of [
      [thermal, solveThermal],
      [classical, solveEntry],
    ] as const) {
      let max = 0,
        time = 0
      solver(entry, {
        onSample(s) {
          if (s.decelerationMS2 > max) {
            max = s.decelerationMS2
            time = entry.utcMs + s.elapsedS * 1000
          }
        },
      })
      expect(flight.maxDecelerationMs).toBe(time)
      expect((flight.sample(time)!.decelerationKmS2! * 1000) / max).toBeCloseTo(1, 4)
    }
  })
})

describe('Transient numerical storage and interpolation', () => {
  it.each(['classical', 'thermal'] as const)(
    'keeps %s mass and velocity monotone and interpolates the original solution at fractional times',
    (model) => {
      const flight = model === 'classical' ? classical : thermal
      const solver = model === 'classical' ? solveEntry : solveThermal
      let previous = flight.sample(entry.utcMs)!
      for (let i = 1; i <= 2000; i++) {
        const s = flight.sample(entry.utcMs + ((flight.endMs - entry.utcMs) * i) / 2000)!
        if (!(
          s.massMg! <= previous.massMg! &&
          s.speedKmS <= previous.speedKmS &&
          s.massMg! > 0 &&
          s.intensity >= 0 &&
          s.lagM >= previous.lagM &&
          s.heightKm <= previous.heightKm
        ))
          throw new Error('Nonphysical interpolated state')
        previous = s
      }
      for (const elapsedMs of [100.41, 793.3, 929.132, 1178.308, 1373.75]) {
        const t = entry.utcMs + elapsedMs
        const result = solver(entry, { maxTimeS: (t - entry.utcMs) / 1000 }).final
        const s = flight.sample(t)!
        expect(Math.abs(s.heightKm * 1000 - result.altitudeM)).toBeLessThan(0.001)
        expect(Math.abs(s.speedKmS * 1000 - result.speedMS)).toBeLessThan(0.1)
        expect(Math.abs(s.massMg! / (result.massKg * 1e6) - 1)).toBeLessThan(0.0002)
        expect(Math.abs(s.opticalW - result.dissipationW * 0.007)).toBeLessThan(0.2)
        expect(magnitude(s.velocity)).toBeCloseTo(s.speedKmS, 10)
        expect(magnitude(subtract(s.position, entry.positionEcefKm))).toBeCloseTo(
          result.distanceM / 1000,
          6,
        )
      }
      expect(previous.massMg).toBeCloseTo(solver(entry).final.massKg * 1e6, 10)
    },
  )
  it('uses one transferable exact-size typed array and survives worker serialization', () => {
    const trace = solveTrace(entry, 'thermal')
    expect(trace.knots.byteLength).toBeLessThan(300000)
    const buffers = traceTransfers(trace)
    expect(buffers).toEqual([trace.knots.buffer])
    const clone = structuredClone(trace, { transfer: buffers })
    expect(trace.knots.byteLength).toBe(0)
    expect(() => numericalSolution(trace)).toThrow(RangeError)
    const same = numericalSolution(clone)
    expect(same.sample(same.peakMs)).toEqual(thermal.sample(thermal.peakMs))
    expect(same.light).toEqual(thermal.light)
  })
  it('solves grazers that have no empirical pulse', () => {
    const angle = Math.PI / 180
    const e: Entry = {
      ...entry,
      massMg: 1,
      entryAngleDeg: 1,
      relativeKmS: 35.6,
      positionEcefKm: { x: WGS84.equatorialRadiusKm + ENTRY_KM, y: 0, z: 0 },
      velocityEcefKmS: { x: -35.6 * Math.sin(angle), y: 35.6 * Math.cos(angle), z: 0 },
    }
    expect(empiricalSolution(e)).toBeNull()
    const result = numericalSolution(solveTrace(e, 'thermal'))
    expect(result.termination).toBe('exit')
    expect(result.sample(result.endMs)!.heightKm).toBeCloseTo(120, 6)
  })
})

describe('Isolated material experiments', () => {
  it('keeps the source unchanged and the original event IDs on local variants', () => {
    const copy = structuredClone(entry)
    const trial = { ...parameters, speedKmS: 39, massMg: 5, densityKgM3: 2300, heatMJkg: 8 }
    const result = numericalSolution(solveTrace(entry, 'experiment', trial))
    expect(entry).toEqual(copy)
    expect(result.entry.id).toBe(entry.id)
    expect(result.entry.utcMs).toBe(entry.utcMs)
    expect(result.entry.positionEcefKm).toEqual(entry.positionEcefKm)
    const s = result.sample(entry.utcMs)!
    expect(s.speedKmS).toBeCloseTo(39, 12)
    expect(s.massMg).toBeCloseTo(5, 12)
    expect(s.diameterMm).toBeCloseTo(1000 * Math.cbrt((6 * 5e-6) / (2300 * Math.PI)), 10)
    expect(result.experiment).toEqual(trial)
    expect(result.densityKgM3).toBe(2300)
    const expected = solveThermal(result.entry, {
      material: { ...referenceMaterial, bulkDensityKgM3: 2300, heatOfAblationJKg: 8e6 },
    })
    expect(result.light.opticalJ).toBeCloseTo(expected.light.opticalJ, 9)
  })
  it('permits a dark physical experiment and restores the thermal baseline', () => {
    const dark = numericalSolution(
      solveTrace(entry, 'experiment', { ...parameters, efficiencyPercent: 0 }),
    )
    expect(dark.peakIntensity).toBe(0)
    expect(dark.peakMagnitude).toBe(Infinity)
    expect(dark.light.peak).toBeNull()
    expect(dark.light.intervals).toHaveLength(0)
    expect(dark.sample(thermal.peakMs)!.intensity).toBe(0)
    expect(dark.sample(thermal.peakMs)!.temperatureK).toBe(
      thermal.sample(thermal.peakMs)!.temperatureK,
    )
    const restored = numericalSolution(solveTrace(entry, 'experiment', parameters))
    expect(restored.peakMs).toBe(thermal.peakMs)
    expect(restored.peakIntensity).toBeCloseTo(thermal.peakIntensity, 12)
  })
  it('marks photometric extrapolation and exposes a separate simulated core only when enabled', () => {
    const shell = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { camo: true, surfaceMassFraction: 0.25 }),
    )
    const s = shell.sample(entry.utcMs + 600)!
    expect(shell.extrapolated).toBe(true)
    expect(s.extrapolated).toBe(true)
    expect(s.temperatureK).toBeGreaterThan(s.coreTemperatureK!)
    expect(shell.photometry.zeroMagnitudeW).toBe(840)
  })
  it('rejects missing, malformed or misplaced trial parameters', () => {
    expect(() => solveTrace(entry, 'experiment')).toThrow(RangeError)
    expect(() => solveTrace(entry, 'thermal', parameters)).toThrow(RangeError)
    for (const key of Object.keys(parameters))
      expect(() => solveTrace(entry, 'experiment', { ...parameters, [key]: NaN })).toThrow(
        RangeError,
      )
  })
})
