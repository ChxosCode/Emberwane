import { describe, expect, it } from 'vitest'
import reference from '../../../docs/perseids/numerical-reference.json'
import { createArrivals, entryRegion } from '../arrivals'
import { exponentialAtmosphere } from '../atmosphere'
import { perseids } from '../showers/perseids'
import { solveMotion, solveTrace, motionSolution, numericalSolution } from '../solutions'
import { field, motionStride } from '../solutions/types'
import { incident, probe, refine, transitionMg } from './perseidNumerics'
import { solveThermal } from './index'

describe('Perseid numerical verification', () => {
  const vertical = incident(0.022, 60, 90)
  const atmosphere = exponentialAtmosphere(5.6e-7, 6000, 100000)

  it.each(['classical', 'thermal'] as const)(
    'reproduces the independent %s vertical entry',
    (model) => {
      const expected = model === 'classical' ? reference.entry : reference.thermal
      const { light, peak, final, termination } = probe(vertical, model, 2000, { atmosphere })
      expect(termination).toBe('mass-limit')
      expect(final.massKg).toBe(1e-12)
      expect(final.elapsedS).toBeCloseTo(expected.final.elapsedS, 7)
      expect(final.speedMS).toBeCloseTo(expected.final.speedMS, 2)
      expect(final.altitudeM).toBeCloseTo(expected.final.altitudeM, 3)
      expect(light.opticalJ).toBeCloseTo(expected.final.opticalJ, 9)
      expect(peak.elapsedS).toBeCloseTo(expected.peak.elapsedS, 5)
      expect(Math.abs(peak.altitudeM - expected.peak.altitudeM)).toBeLessThan(0.2)
      expect(peak.opticalW).toBeCloseTo(expected.peak.opticalW, 6)
      expect(light.intervals).toEqual([])
      if (model === 'thermal') {
        if (!('temperatureK' in final)) throw new Error('Missing temperature')
        const target = reference.thermal
        expect(final.temperatureK).toBeCloseTo(target.final.temperatureK, 5)
        expect(final.heatingJ).toBeCloseTo(target.final.heatingJ, 8)
        expect(final.radiationJ).toBeCloseTo(target.final.radiationJ, 8)
        expect(light.fwhmS).toBeCloseTo(target.fwhmS, 6)
      }
    },
  )

  it.each([55.9, 60, 63.7])('resolves the first Classical cutoff at %f km/s', (speed) => {
    const critical = transitionMg(speed)
    for (const factor of [0.9999, 1.0001]) {
      const { original } = refine(incident(critical * factor, speed, 90), 'classical')
      expect(original.termination).toBe(factor < 1 ? 'mass-limit' : 'speed-limit')
    }
  })

  it.each(['classical', 'thermal', 'two-zone'] as const)(
    'resolves grazing, trial and shell boundaries for %s',
    (model) => {
      expect(refine(incident(1e6, 63.7, 0.01), model, 8000).original.termination).toBe('exit')
      expect(refine(incident(0.022, 55.9, 0.05), model, 365).original.termination).toBe('exit')
      expect(refine(incident(0.01, 75, 50), model, 100).original.termination).toBe('mass-limit')
      expect(refine(incident(1e6, 60, 50), model).original.light.intervals[0]?.clippedStart).toBe(
        true,
      )
      expect(() => probe(vertical, model, 2000, { maxSteps: 1 })).toThrow(/Incomplete/)
      expect(() => probe(vertical, model, 2000, { maxTimeS: 0.0001 })).toThrow(/Incomplete/)
    },
  )

  it('accounts for energy in both temperature zones and a receding core', () => {
    const result = solveThermal(vertical, { surfaceMassFraction: 0.25 })
    expect(result.peakTemperature.temperatureK).toBeGreaterThan(
      result.peakTemperature.coreTemperatureK,
    )
    expect(result.final.carriedJ).toBeGreaterThan(0)
    expect(Math.abs(result.final.thermalResidualJ / result.final.heatingJ)).toBeLessThan(1e-6)
    expect(result.evaporationOnset!.elapsedS).toBeLessThan(
      solveThermal(vertical).evaporationOnset!.elapsedS,
    )
  })

  it('distinguishes a barely crossed threshold from a faint pulse with no crossing', () => {
    const mag = solveThermal(vertical, { stepS: 0.00025 }).light.peak!.absoluteMag
    for (const stepS of [0.001, 0.0005, 0.00025]) {
      const observed = (thresholdMag: number) =>
        solveThermal(vertical, { stepS, thresholdMag }).light
      const miss = observed(mag - 0.0001)
      const hit = observed(mag + 0.0001)
      expect(miss.peak).toEqual(hit.peak)
      expect(miss.intervals).toHaveLength(0)
      expect(hit.intervals).toHaveLength(1)
      expect(hit.intervals[0]!.startS).toBeLessThan(hit.peak!.elapsedS)
      expect(hit.intervals[0]!.endS).toBeGreaterThan(hit.peak!.elapsedS)
    }
  })

  it.each(['classical', 'thermal'] as const)(
    'keeps the %s peak stable when tightening either termination criterion',
    (model) => {
      for (const mass of [0.01, 0.022, 65, 1e6]) {
        const entry = incident(mass, 60, 50)
        const base = probe(entry, model, 2000)
        const finer = probe(
          entry,
          model,
          2000,
          base.termination === 'mass-limit' ? { minMassKg: 1e-13 } : { minSpeedMS: 2000 },
        )
        expect(finer.final.elapsedS).toBeGreaterThan(base.final.elapsedS)
        expect(finer.peak).toEqual(base.peak)
        expect(base.residualFraction).toBeLessThan(0.0001)
        expect(Math.abs(finer.light.opticalJ / base.light.opticalJ - 1)).toBeLessThan(0.0001)
      }
    },
  )

  it.each(['classical', 'thermal'] as const)(
    'replays the same compact and diagnostic %s state on both sides of 0.2 mg',
    (model) => {
      const start = Date.UTC(2026, 7, 13, 8)
      const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
      const entries = createArrivals(837294, perseids).between(
        start,
        start + 60_000,
        entryRegion(site, 150),
      )
      for (const entry of [entries[0]!, entries.find((e) => e.massMg >= 0.2)!]) {
        const compact = solveMotion(entry, model)
        const trace = solveTrace(entry, model)
        const sky = motionSolution(compact)
        const detail = numericalSolution(trace)
        expect(sky.light).toEqual(detail.light)
        expect(sky.termination).toBe(detail.termination)
        expect(sky.peakMs).toEqual(detail.peakMs)
        const columns = [field.seconds, field.distanceM, field.speedMS, field.opticalW]
        const count = trace.knots.length / trace.stride
        expect(compact.knots.length).toBe(count * motionStride)
        for (let i = 0; i < count; i++)
          for (const [j, column] of columns.entries()) {
            if (compact.knots[i * motionStride + j] !== trace.knots[i * trace.stride + column])
              throw new Error('Mismatched state at ' + i + ' for ' + entry.id)
          }
        for (const t of [sky.peakMs, sky.endMs, sky.peakMs - 0.2, sky.onsetMs, sky.peakMs + 0.2]) {
          expect(sky.sampleMotion(t)).toEqual(detail.sampleMotion(t))
        }
      }
    },
  )
})
