import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion, type Entry } from '../arrivals'
import { createFlight } from '../flights/model'
import { resolveMaterial, type MaterialProfileId } from '../materials'
import { solveEntry, solveThermal } from '../physics'
import { motionSolution, numericalSolution, solveMotion, solveTrace, traceTransfers } from './index'
import { field, motionStride, type MotionTrace } from './types'

const start = Date.UTC(2026, 11, 14, 8)
const arrivals = createArrivals(837294)
const chicago = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
const local = arrivals.between(start, start + 120_000, chicago)
const crossing = local.find((e) => e.utcMs === start + 86_533)!

function compare(
  entry: Entry,
  model: MotionTrace['model'],
  profile: MaterialProfileId = 'reference',
  realization = 0,
) {
  const sky = solveMotion(entry, model, profile, realization)
  const inspector = solveTrace(entry, model, undefined, { profile, realization })
  expect(inspector.densityKgM3).toBe(
    resolveMaterial(entry, profile, realization)[model].bulkDensityKgM3,
  )
  const flight = motionSolution(sky)
  const details = numericalSolution(inspector)
  const samples = inspector.knots.length / inspector.stride
  expect(sky.entry).toBe(entry)
  expect(sky.knots.byteLength).toBe(samples * 32)
  expect(sky.knots.buffer.byteLength).toBe(sky.knots.byteLength)
  expect(sky.light).toEqual(inspector.light)
  expect(sky.termination).toBe(inspector.termination)
  expect(sky.terminalMassKg).toBe(inspector.knots[(samples - 1) * inspector.stride + field.massKg])
  for (let i = 0; i < samples; i++) {
    const a = i * motionStride
    const b = i * inspector.stride
    if (
      sky.knots[a] !== inspector.knots[b + field.seconds] ||
      sky.knots[a + 1] !== inspector.knots[b + field.distanceM] ||
      sky.knots[a + 2] !== inspector.knots[b + field.speedMS] ||
      sky.knots[a + 3] !== inspector.knots[b + field.opticalW]
    )
      throw new Error(`Different ${model} state for ${entry.id} at sample ${i}`)
  }
  expect(flight.peakMs).toBe(details.peakMs)
  expect(flight.endMs).toBe(details.endMs)
  expect(flight.peakIntensity).toBe(details.peakIntensity)
  expect(flight.peakMagnitude).toBe(details.peakMagnitude)
  for (const t of [
    flight.peakMs,
    flight.peakMs + 0.002,
    flight.peakMs - 0.002,
    flight.onsetMs - 0.1,
    flight.onsetMs,
    flight.onsetMs + 0.25,
    flight.endMs - 0.001,
    flight.endMs,
    flight.endMs + 0.01,
  ]) {
    expect(flight.sampleMotion(t)).toEqual(details.sampleMotion(t))
  }
  return flight
}

describe('Numerical sky trajectories', () => {
  it.each(['variable', 'mixture'] as const)(
    'uses the assigned %s body in both paths at every accepted step',
    (profile) => {
      for (const realization of [0, 7]) {
        const material = resolveMaterial(crossing, profile, realization)
        const thermal = compare(crossing, 'thermal', profile, realization)
        const classical = compare(crossing, 'classical', profile, realization)
        expect(thermal.light).toEqual(solveThermal(crossing, { material: material.thermal }).light)
        expect(classical.terminalMassKg).toEqual(
          solveEntry(crossing, { body: material.classical }).final.massKg,
        )
        expect(thermal.light.peak?.altitudeM).not.toBe(
          solveMotion(crossing, 'thermal').light.peak?.altitudeM,
        )
      }
    },
  )

  it('keeps the original family when a trial overrides properties and optional thermal conventions', () => {
    const original = resolveMaterial(crossing, 'mixture')
    const options = { profile: 'mixture' as const }
    const baseline = solveTrace(crossing, 'thermal', undefined, options)
    const altered = solveTrace(crossing, 'thermal', undefined, {
      ...options,
      camo: true,
      surfaceMassFraction: 0.25,
    })
    expect(altered.densityKgM3).toBe(original.thermal.bulkDensityKgM3)
    const experiment = {
      massMg: crossing.massMg,
      speedKmS: crossing.relativeKmS,
      densityKgM3: original.thermal.bulkDensityKgM3,
      heatMJkg: original.thermal.heatOfAblationJKg / 1e6,
      efficiencyPercent: 0.7,
    }
    const trial = solveTrace(crossing, 'experiment', experiment, options)
    // 0.7 / 100 differs from 0.007 by one ULP. This may round the
    // substep optical maximum differently but cannot change the UTC or mass.
    const peakMs = numericalSolution(baseline).peakMs
    const trialSolution = numericalSolution(trial)
    expect(trialSolution.peakMs).toBe(peakMs)
    expect(trialSolution.sample(peakMs)!.massMg).toBe(
      numericalSolution(baseline).sample(peakMs)!.massMg,
    )
    const edited = solveTrace(crossing, 'experiment', { ...experiment, densityKgM3: 1600 }, options)
    expect(edited.densityKgM3).toBe(1600)
    expect(edited.light.peak!.elapsedS).not.toBe(baseline.light.peak!.elapsedS)
    expect(edited.entry.id).toBe(crossing.id)
    expect(solveTrace(crossing, 'thermal', undefined, options).light).toEqual(baseline.light)
  })

  it.each(['classical', 'thermal'] as const)(
    'keeps every %s inspector knot and all optical landmarks exactly',
    (model) => {
      for (const entry of [
        local[0]!,
        crossing,
        { ...crossing, massMg: 0.2 },
        { ...crossing, massMg: 1e6 },
      ]) {
        compare(entry, model)
      }
    },
  )

  it('preserves an atmospheric exit with no empirical counterpart', () => {
    const region = entryRegion({ latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 }, 1400)
    const entries = arrivals.between(start + 5742, start + 5743, region)
    const grazer = entries.find((e) => e.id.endsWith('.63.-14.0'))!
    expect(createFlight(grazer)).toBeNull()
    const flight = compare(grazer, 'thermal')
    expect(flight.termination).toBe('exit')
    expect(flight.endMs - grazer.utcMs).toBeGreaterThan(27000)
  })

  it('reconstructs the exact peak after worker transfer and rejects a detached buffer', () => {
    const trace = solveMotion(crossing, 'thermal')
    const before = motionSolution(trace)
    const peak = before.sampleMotion(before.peakMs)
    const data = structuredClone(trace, { transfer: traceTransfers(trace) })
    expect(() => motionSolution(trace)).toThrow(RangeError)
    const after = motionSolution(data)
    expect(after.sampleMotion(after.peakMs)).toEqual(peak)
  })
})
