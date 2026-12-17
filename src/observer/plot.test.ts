import { describe, expect, it } from 'vitest'
import { observeAt } from '../astronomy/observation'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { flightObserver } from '../simulation/flights/observer'
import { empiricalSolution, numericalSolution, solveTrace } from '../simulation/solutions'
import { environment } from '../simulation/visibility/environment'
import { formatMetric, metricValue, plotSeries, timeTicks, valueScale } from './plot'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const empirical = empiricalSolution(entry)!
const thermal = numericalSolution(solveTrace(entry, 'thermal'))
const observer = flightObserver(site)
const env = environment(observeAt({ site, epochUtcMs: epoch }, 0))
const open = { width: 1, height: 1, alpha: new Uint8Array([0]) }
const blocked = { ...open, alpha: new Uint8Array([255]) }

describe('Inspection readings and shared model axes', () => {
  it('compares model values at the same physical instant', () => {
    const instant = empirical.peakMs
    const empiricalPeak = empirical.sample(instant)!
    const thermalAtEmpiricalPeak = thermal.sample(instant)!
    expect(formatMetric('power', empiricalPeak, observer, env, open)).toBe('1,049 W')
    expect(formatMetric('power', thermalAtEmpiricalPeak, observer, env, open)).toBe('308 W')
    expect(formatMetric('temperature', empiricalPeak, observer, env, open)).toBe('Unavailable')
    expect(formatMetric('temperature', thermalAtEmpiricalPeak, observer, env, open)).toBe('1,601 K')
    expect(metricValue('density', thermalAtEmpiricalPeak, observer, 0.2, open)).toBeCloseTo(5, 1)
    expect(metricValue('efficiency', thermalAtEmpiricalPeak, observer, 0.2, open)).toBeCloseTo(
      0.7,
      9,
    )
    expect(formatMetric('mass', thermal.sample(thermal.endMs)!, observer, env, open)).not.toBe(
      '0 mg',
    )
  })
  it('keeps the intrinsic magnitude independent of a local obstruction', () => {
    const p = empirical.sample(empirical.peakMs)!
    // The example peaks high in the sky. Lower the line of sight into the
    // foreground to exercise both an obstruction and its transparent twin.
    const { x, y, z } = env.sky.observerEcefKm
    const low = { ...p, position: { x: x + 150, y, z } }
    expect(metricValue('received', low, observer, 0.2, open)).toBeTypeOf('number')
    expect(metricValue('received', low, observer, 0.2, blocked)).toBeNull()
    expect(formatMetric('received', low, observer, env, blocked)).toBe('Obscured')
    expect(metricValue('absolute', low, observer, 0.2, blocked)).toBeCloseTo(
      empirical.peakMagnitude,
      8,
    )
    expect(metricValue('received', low, observer, 0.5, open)!).toBeGreaterThan(
      metricValue('received', low, observer, 0.2, open)!,
    )
    expect(formatMetric('absolute', empirical.sample(epoch)!, observer, env, open)).toBe('No light')
  })
  it('includes sub-pixel peaks, clips zoomed data and stops the graph at termination', () => {
    const full = plotSeries(empirical, 'power', epoch, thermal.endMs, 3, observer, 0.2, open)
    expect(full.points.some((p) => p.utcMs === empirical.peakMs)).toBe(true)
    expect(
      full.points.some((p) => p.utcMs === epoch + empirical.light.halfMaximum!.endS * 1000),
    ).toBe(true)
    expect(full.points.at(-1)!.utcMs).toBe(empirical.endMs)
    expect(
      plotSeries(empirical, 'power', thermal.peakMs, thermal.endMs, 20, observer, 0.2, open).points,
    ).toHaveLength(0)
    const zoom = plotSeries(thermal, 'mass', epoch + 900, epoch + 1200, 10, observer, 0.2, open)
    expect(zoom.points[0]!.utcMs).toBe(epoch + 900)
    expect(zoom.points.at(-1)!.utcMs).toBe(epoch + 1200)
    expect(zoom.points.every((p, i) => !i || p.utcMs > zoom.points[i - 1]!.utcMs)).toBe(true)
  })
  it('displays the same physical scale, inverted magnitudes and logarithmic density', () => {
    const lines = [empirical, thermal].map((s) =>
      plotSeries(s, 'power', epoch, epoch + 2000, 80, observer, 0.2, open),
    )
    const power = valueScale(lines, 'power', false, 4)
    expect(power.fraction(0)).toBe(1)
    expect(power.fraction(1049)).toBeGreaterThan(power.fraction(1480))
    expect(power.fraction(1480)).toBeGreaterThanOrEqual(0)
    const mag = valueScale(
      [plotSeries(empirical, 'absolute', epoch, epoch + 2000, 80, observer, 0.2, open)],
      'absolute',
      false,
      4,
    )
    expect(mag.fraction(1)).toBeLessThan(mag.fraction(5))
    const density = valueScale(
      [plotSeries(thermal, 'density', epoch, epoch + 2000, 80, observer, 0.2, open)],
      'density',
      true,
      4,
    )
    expect(density.fraction(1) - density.fraction(10)).toBeCloseTo(
      density.fraction(10) - density.fraction(100),
      12,
    )
    const unsupported = plotSeries(empirical, 'mass', epoch, epoch + 2000, 80, observer, 0.2, open)
    expect(valueScale([unsupported], 'mass', false, 4).empty).toBe(true)
  })
  it('labels zoomed times relative to entry', () => {
    const ticks = timeTicks(epoch, epoch + 1000, epoch + 1050, 600)
    expect(ticks[0]).toEqual({ label: '1000 ms', fraction: 0 })
    expect(ticks.at(-1)).toEqual({ label: '1050 ms', fraction: 1 })
    expect(timeTicks(epoch, epoch, epoch + 2000, 900)[0]).toEqual({ label: '0 s', fraction: 0 })
  })
  it('retains unique ticks for a very narrow altitude interval and ignores nonpositive log values', () => {
    const zoom: Parameters<typeof valueScale>[0] = [
      {
        model: 'thermal',
        points: [
          { utcMs: epoch, value: 119.9999 },
          { utcMs: epoch + 1, value: 119.9998 },
        ],
      },
    ]
    const { ticks } = valueScale(zoom, 'height', false, 4)
    expect(new Set(ticks.map((t) => t.label)).size).toBe(ticks.length)
    const empty = valueScale(
      [
        {
          model: 'thermal',
          points: [
            { utcMs: epoch, value: 0 },
            { utcMs: epoch + 1, value: null },
          ],
        },
      ],
      'mass',
      true,
      3,
    )
    expect(empty.empty).toBe(true)
    expect(empty.ticks.every((t) => Number.isFinite(t.fraction))).toBe(true)
  })
})
