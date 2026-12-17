import { describe, it, expect } from 'vitest'
import { WGS84 } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { magnitude, subtract } from '../../astronomy/vector'
import { createArrivals, entryRegion, ENTRY_KM } from '../arrivals'
import { exponentialAtmosphere } from '../atmosphere'
import { solveEntry, referenceBody, type EntryInput, type PhysicalState } from './index'

const radiusKm = WGS84.equatorialRadiusKm + ENTRY_KM
const vertical: EntryInput = {
  id: 'equator',
  utcMs: 0,
  massMg: 1,
  positionEcefKm: { x: radiusKm, y: 0, z: 0 },
  velocityEcefKmS: { x: -35.6, y: 0, z: 0 },
}
const vacuum = exponentialAtmosphere(0, 6000)
const exponential = exponentialAtmosphere(5.6e-7, 6000, 100_000)
const start = Date.UTC(2026, 11, 14, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chicago = createArrivals(837294).between(
  start + 86_533,
  start + 86_534,
  entryRegion(site, 150),
)[0]!

describe('Independent integrations', () => {
  // docs/reference-entry.py uses the integrated atmospheric column and
  // Simpson quadrature with log(v0/v) as independent variable.
  it.each([
    [100000, 0.562163637181, 35511.797282317, 9.691253949621e-7],
    [90000, 0.844928111419, 35110.288678989, 8.410214244274e-7],
    [80000, 1.136856945514, 32717.716880441, 3.73605440392e-7],
    [70000, 1.561114408728, 10620.64969944, 3.111006412579e-9],
  ])(
    'matches an independent exponential-atmosphere solution at %d m',
    (altitude, elapsed, speed, mass) => {
      const { termination, final } = solveEntry(vertical, {
        atmosphere: exponential,
        maxTimeS: elapsed,
      })
      expect(termination).toBe('time-limit')
      expect(final.elapsedS).toBe(elapsed)
      expect(Math.abs(final.altitudeM - altitude)).toBeLessThan(0.0001)
      expect(Math.abs(final.speedMS - speed)).toBeLessThan(0.0001)
      expect(Math.abs(final.massKg / mass - 1)).toBeLessThan(1e-7)
    },
  )
  it.each([
    [11000, 70082.04489552, 1.553523963683, 3.2412377517e-9],
    [3000, 67847.04130806, 1.947481072214, 1.85142438186e-9],
    [2500, 67605.52464614, 2.035732595297, 1.826141514657e-9],
  ])('locates the %d m/s cutoff within a step', (minSpeedMS, altitude, time, mass) => {
    const { termination, final } = solveEntry(vertical, { atmosphere: exponential, minSpeedMS })
    expect(termination).toBe('speed-limit')
    expect(final.speedMS).toBe(minSpeedMS)
    expect(Math.abs(final.elapsedS - time)).toBeLessThan(1e-8)
    expect(Math.abs(final.altitudeM - altitude)).toBeLessThan(0.0001)
    expect(Math.abs(final.massKg / mass - 1)).toBeLessThan(1e-7)
  })

  it('matches the closed-form solution for drag at constant density without ablation', () => {
    const rho = 1e-5,
      t = 1.125
    const { initial, final } = solveEntry(vertical, {
      atmosphere: { densityAt: () => rho },
      body: { ...referenceBody, ablationS2M2: 0 },
      maxTimeS: t,
    })
    // v' = -b v², x' = v
    const b = (Math.PI * (initial.diameterM / 2) ** 2 * rho) / initial.massKg
    expect(final.massKg).toBe(initial.massKg)
    expect(final.speedMS).toBeCloseTo(initial.speedMS / (1 + b * initial.speedMS * t), 7)
    expect(final.distanceM).toBeCloseTo(Math.log1p(b * initial.speedMS * t) / b, 7)
  })

  it('shows fourth-order convergence in smooth air before any cutoffs', () => {
    const speeds = [0.008, 0.004, 0.002].map(
      (stepS) =>
        solveEntry(vertical, { stepS, atmosphere: exponential, maxTimeS: 1 }).final.speedMS,
    )
    const ratio = (speeds[0]! - speeds[1]!) / (speeds[1]! - speeds[2]!)
    expect(ratio).toBeGreaterThan(15)
    expect(ratio).toBeLessThan(17)
  })
})

describe('Classical three-dimensional entry', () => {
  it('uses the actual 2B velocity, SI units, immutable samples and reproducible elapsed time', () => {
    const before = structuredClone(chicago)
    const samples: PhysicalState[] = []
    const result = solveEntry(chicago, { onSample: (s) => samples.push(s) })
    const { initial, final } = result
    expect(result.entryId).toBe('GEM.1.v1.837294.stream.2z03k8.1.11.0')
    expect(result.entryUtcMs).toBe(start + 86533)
    expect(initial.massKg * 1e6).toBeCloseTo(chicago.massMg, 12)
    expect(initial.speedMS).toBeCloseTo(1000 * chicago.relativeKmS, 9)
    expect(initial.kineticJ).toBeCloseTo(68675.847956, 4)
    expect(initial.altitudeM).toBeCloseTo(chicago.elevationM, 5)
    expect(initial.diameterM * 1000).toBeCloseTo(4.729, 3)
    expect(result.termination).toBe('speed-limit')
    expect(final.altitudeM).toBeCloseTo(56584.71, 2)
    expect(magnitude(final.velocityEcefMS)).toBeCloseTo(final.speedMS, 9)
    expect(magnitude(subtract(final.positionEcefM, initial.positionEcefM))).toBeCloseTo(
      final.distanceM,
      7,
    )
    expect(samples).toHaveLength(result.steps + 1)
    expect(samples[0]).toBe(initial)
    expect(samples.at(-1)).toBe(final)
    expect(Object.isFrozen(initial)).toBe(true)
    expect(Object.isFrozen(final.positionEcefM)).toBe(true)
    expect(solveEntry(chicago)).toEqual(result)
    expect(solveEntry({ ...chicago, utcMs: 0 }).final).toEqual(final)
    expect(chicago).toEqual(before)
  })
  it('keeps decreasing speed, mass and energy and satisfies the mass–speed invariant throughout', () => {
    let previous: PhysicalState | undefined
    let integratedJ = 0
    let maxResidual = 0
    const result = solveEntry(chicago, {
      onSample(s) {
        if (previous) {
          if (!(
            s.elapsedS > previous.elapsedS &&
            s.distanceM > previous.distanceM &&
            s.speedMS > 0 &&
            s.speedMS <= previous.speedMS &&
            s.massKg > 0 &&
            s.massKg <= previous.massKg &&
            s.kineticJ <= previous.kineticJ &&
            s.dissipationW >= 0
          ))
            throw new Error('Nonphysical entry state')
          integratedJ +=
            ((previous.dissipationW + s.dissipationW) * (s.elapsedS - previous.elapsedS)) / 2
        }
        const residual =
          Math.log(s.massKg / (chicago.massMg * 1e-6)) -
          (referenceBody.ablationS2M2 / 2) * (s.speedMS ** 2 - (chicago.relativeKmS * 1000) ** 2)
        maxResidual = Math.max(maxResidual, Math.abs(residual))
        previous = s
      },
    })
    expect(maxResidual).toBeLessThan(1e-8)
    expect(integratedJ / result.dissipatedJ).toBeCloseTo(1, 5)
    expect(result.dissipatedJ).toBeLessThan(result.initial.kineticJ)
  })
  it('denser bodies reach the same speed deeper, with equal mass for fixed σ', () => {
    const states = [1400, 2000, 2800].map(
      (bulkDensityKgM3) =>
        solveEntry(chicago, { body: { ...referenceBody, bulkDensityKgM3 } }).final,
    )
    for (const i of [1, 2]) {
      expect(states[i]!.altitudeM).toBeLessThan(states[i - 1]!.altitudeM)
      expect(states[i]!.massKg / states[0]!.massKg).toBeCloseTo(1, 7)
    }
  })
})

describe('Physical termination and numerical limits', () => {
  it('stops at the near ground crossing in vacuum, preserving speed and mass', () => {
    const { initial, final, termination, dissipatedJ } = solveEntry(vertical, {
      atmosphere: vacuum,
      stepS: 0.013,
    })
    expect(termination).toBe('ground')
    expect(final.elapsedS).toBeCloseTo(120000 / 35600, 11)
    expect(final.altitudeM).toBeCloseTo(0, 6)
    expect(final.positionEcefM.x).toBeCloseTo(WGS84.equatorialRadiusKm * 1000, 7)
    expect(final.speedMS).toBe(initial.speedMS)
    expect(final.massKg).toBe(initial.massKg)
    expect(dissipatedJ).toBe(0)
  })
  it('uses the polar radius on a polar trajectory', () => {
    const polar = {
      ...vertical,
      positionEcefKm: { x: 0, y: 0, z: WGS84.polarRadiusKm + ENTRY_KM },
      velocityEcefKmS: { x: 0, y: 0, z: -35.6 },
    }
    const { final, termination } = solveEntry(polar, { atmosphere: vacuum })
    expect(termination).toBe('ground')
    expect(final.distanceM).toBeCloseTo(120000, 6)
    expect(final.positionEcefM.z).toBeCloseTo(WGS84.polarRadiusKm * 1000, 6)
  })
  it('follows a slow grazer through closest approach to the outbound 120 km crossing', () => {
    const angle = 5.045 * DEG
    const grazer = {
      ...vertical,
      velocityEcefKmS: { x: -35.6 * Math.sin(angle), y: 35.6 * Math.cos(angle), z: 0 },
    }
    let lowest = Infinity
    const { termination, final } = solveEntry(grazer, {
      stepS: 0.01,
      onSample(s) {
        lowest = Math.min(lowest, s.altitudeM)
      },
    })
    expect(termination).toBe('exit')
    expect(lowest).toBeCloseTo(1000 * (radiusKm * Math.cos(angle) - WGS84.equatorialRadiusKm), 2)
    expect(final.distanceM).toBeCloseTo(2000 * radiusKm * Math.sin(angle), 6)
    expect(final.elapsedS).toBeGreaterThan(120)
    expect(final.altitudeM).toBeCloseTo(120000, 5)
    expect(final.speedMS).toBeGreaterThan(2500)
    expect(final.speedMS).toBeLessThan(4000)
  })
  it('resolves an early mass cutoff while speed is still high', () => {
    const fast = { ...vertical, velocityEcefKmS: { x: -71, y: 0, z: 0 } }
    const { termination, initial, final } = solveEntry(fast)
    expect(termination).toBe('mass-limit')
    expect(final.massKg).toBe(1e-12)
    const speed = Math.sqrt(
      initial.speedMS ** 2 +
        (2 * Math.log(final.massKg / initial.massKg)) / referenceBody.ablationS2M2,
    )
    expect(Math.abs(final.speedMS - speed)).toBeLessThan(0.005)
  })
  it('brackets the first of two competing thresholds and protects very small bodies with coarse steps', () => {
    const atmosphere = { densityAt: () => 0.002 }
    const minSpeedMS = 35595
    const massAtCutoff =
      1e-6 * Math.exp((referenceBody.ablationS2M2 / 2) * (minSpeedMS ** 2 - 35600 ** 2))
    for (const earlier of [true, false]) {
      const minMassKg = massAtCutoff * (earlier ? 1.0001 : 0.9999)
      const result = solveEntry(vertical, { stepS: 1, atmosphere, minSpeedMS, minMassKg })
      expect(result.termination).toBe(earlier ? 'mass-limit' : 'speed-limit')
      expect(result.steps).toBe(1)
      expect(result.final.elapsedS).toBeGreaterThan(0)
      expect(result.final.speedMS).toBeGreaterThanOrEqual(minSpeedMS)
      expect(result.final.massKg).toBeGreaterThanOrEqual(minMassKg)
    }
  })
  it('reports numerical guards distinctly and avoids a spurious extra time step', () => {
    const { termination, steps, final } = solveEntry(vertical, {
      atmosphere: vacuum,
      maxTimeS: 2,
      maxSteps: 2000,
    })
    expect(termination).toBe('time-limit')
    expect(steps).toBe(2000)
    expect(final.elapsedS).toBe(2)
    const short = solveEntry(vertical, { maxSteps: 2 })
    expect(short.termination).toBe('step-limit')
    expect(short.final.elapsedS).toBe(0.002)
    const exact = solveEntry(vertical, {
      atmosphere: vacuum,
      stepS: 120000 / 35600 / 1000,
      maxSteps: 1000,
    })
    expect(exact.termination).toBe('ground')
    expect(exact.steps).toBe(1000)
  })
  it('reports a single state if the initial body already meets a cutoff', () => {
    let calls = 0
    const result = solveEntry(vertical, {
      minMassKg: 2e-6,
      onSample() {
        calls++
      },
    })
    expect(calls).toBe(1)
    expect(result.termination).toBe('mass-limit')
    expect(result.steps).toBe(0)
    expect(result.initial).toBe(result.final)
  })
  it('rejects invalid, outbound and tangential entries', () => {
    const zero = { x: 0, y: 0, z: 0 }
    for (const fields of [
      { id: '' },
      { utcMs: NaN },
      { massMg: 0 },
      { massMg: Infinity },
      { velocityEcefKmS: zero },
      { positionEcefKm: zero },
      { positionEcefKm: { ...zero, x: NaN } },
      { velocityEcefKmS: { ...zero, x: Infinity } },
      { velocityEcefKmS: { ...zero, x: 35.6 } },
      { velocityEcefKmS: { ...zero, y: 35.6 } },
    ])
      expect(() => solveEntry({ ...vertical, ...fields })).toThrow(RangeError)
  })
  it('rejects invalid limits and nonphysical air, including at intermediate stages', () => {
    for (const bad of [0, -1, Infinity, NaN]) {
      for (const key of ['stepS', 'maxTimeS', 'maxSteps', 'minMassKg', 'minSpeedMS'])
        expect(() => solveEntry(vertical, { [key]: bad })).toThrow(RangeError)
    }
    expect(() => solveEntry(vertical, { maxSteps: 1.5 })).toThrow(RangeError)
    for (const invalid of [-1, NaN, Infinity]) {
      const atmosphere = { densityAt: (altitudeM: number) => (altitudeM < 119999 ? invalid : 0) }
      expect(() => solveEntry(vertical, { atmosphere })).toThrow(RangeError)
    }
  })
})
