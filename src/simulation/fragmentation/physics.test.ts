import { describe, it, expect } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { standard1976 } from '../atmosphere'
import { equivalentDiameterM } from '../physics/body'
import { entryPath } from '../physics/path'
import { referenceMaterial } from '../physics/thermal'
import { solveThermal } from '../physics/thermalSolver'
import { grainGroups } from './grains'
import { fragmentFlight } from './physics'
import { breakupDefaults } from './settings'
import type { PhysicalBranch, FragmentSettings, PhysicalSystem } from './types'

const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const [arrival] = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))
const entry = arrival!
const split = {
  ...breakupDefaults('split'),
  trigger: 'pressure' as const,
  threshold: 10,
  fraction: 1,
  count: 8,
}
const dust = {
  ...breakupDefaults('dust'),
  trigger: 'altitude' as const,
  threshold: 93.5,
  minDiameterUm: 7,
  maxDiameterUm: 90,
  index: 2,
  fraction: 1 / 3,
}
const erosion = {
  ...breakupDefaults('erosion'),
  trigger: 'pressure' as const,
  threshold: 2.5,
  erosion: 0.2,
  bins: 2,
  batches: 4,
  minDiameterUm: 150,
  maxDiameterUm: 350,
  fraction: 0.45,
}
const combined = {
  ...erosion,
  mode: 'combined' as const,
  count: 3,
  fraction: 0.7,
  dustFraction: 0.5,
}

function solve(settings: FragmentSettings, stepS = 0.001) {
  return fragmentFlight(entry, referenceMaterial, settings, { stepS })
}

function checkTransfers({ branches, budget }: PhysicalSystem) {
  expect(new Set(branches.map((b) => b.id)).size).toBe(branches.length)
  for (const b of branches) {
    expect(['time-limit', 'step-limit']).not.toContain(b.termination)
    const k = b.knots
    expect(k[9]).toBe(0)
    for (let i = 10; i < k.length; i += 10) {
      if (!(
        k[i]! > k[i - 10]! &&
        k[i + 1]! >= k[i - 9]! &&
        k[i + 2]! <= k[i - 8]! &&
        k[i + 3]! <= k[i - 7]! &&
        k[i + 9]! >= k[i - 1]!
      ))
        throw new Error('Nonphysical accepted sample at ' + i + ' in ' + b.id)
    }
    const children = branches.filter((c) => c.parentId === b.id)
    if (b.termination !== 'split' && b.termination !== 'release') {
      expect(children).toHaveLength(0)
      continue
    }
    expect(children.length).toBeGreaterThan(0)
    let transferred = 0
    for (const c of children) {
      // Same instant, position, direction, speed and temperature across
      // segments. Mass equality also conserves momentum and kinetic and
      // sensible energy across each impulse under the common material law.
      expect(c.knots[0]).toBe(k.at(-10))
      expect(c.knots[1]).toBe(k.at(-9))
      expect(c.knots[2]).toBe(k.at(-8))
      expect(c.knots[8]).toBe(k.at(-2))
      transferred += c.multiplicity * c.knots[3]!
    }
    expect(transferred / k.at(-7)!).toBeCloseTo(1, 12)
  }
  expect((budget.vaporizedKg + budget.residualKg) / budget.initialKg).toBeCloseTo(1, 11)
  expect(budget.opticalJ).toBeCloseTo((budget.initialJ - budget.residualJ) * 0.007, 8)
  expect(
    Math.abs(budget.thermalResidualJ) / (budget.vaporizedKg * referenceMaterial.heatOfAblationJKg),
  ).toBeLessThan(1e-6)
}

describe('Collinear thermal fragmentation', () => {
  it.each([split, dust, erosion, combined])(
    'conserves the solid, mechanical and thermal ledgers in $mode',
    (settings) => {
      const system = solve(settings)
      checkTransfers(system)
      expect(system.events.length).toBeGreaterThan(0)
      const replay = solve(settings)
      expect(replay.events).toEqual(system.events)
      expect(replay.budget).toEqual(system.budget)
      for (const [i, b] of system.branches.entries()) {
        expect(replay.branches[i]!.id).toBe(b.id)
        expect(replay.branches[i]!.knots.at(-10)).toBe(b.knots.at(-10))
      }
    },
  )
  it('matches the intact solution when no trigger fires or the release has no effect', () => {
    const original = solveThermal(entry)
    for (const settings of [
      { ...split, threshold: 1e5 },
      { ...split, count: 1 },
      { ...erosion, erosion: 0 },
    ]) {
      const result = solve(settings)
      expect(result.events).toHaveLength(0)
      expect(result.branches).toHaveLength(1)
      const branch = result.branches[0]!
      expect(branch.termination).toBe(original.termination)
      expect(branch.knots.at(-10)).toBe(original.final.elapsedS)
      expect(branch.knots.at(-9)).toBe(original.final.distanceM)
      expect(result.budget.opticalJ).toBe(original.light.opticalJ)
    }
  })
  it('doubles the instantaneous power with eight equal unshielded pieces and does not count a breakup flash', () => {
    const { branches, events } = solve(split)
    const [a, b] = branches
    expect(events[0]!.elapsedS).toBeCloseTo(1.01137524, 7)
    expect(events[0]!.pressurePa).toBeCloseTo(10000, 6)
    expect(events[0]!.altitudeM).toBeCloseTo(85025.71, 1)
    expect(events[0]!.releasedKg * 1e6).toBeCloseTo(96.589, 3)
    expect(b!.multiplicity).toBe(8)
    expect((b!.knots[7]! * 8) / a!.knots.at(-3)!).toBeCloseTo(2, 12)
    expect(b!.knots[9]).toBe(0)
  })
  it('forms an unequal pair by separating a fraction from the heavier remnant', () => {
    const { branches } = solve({ ...split, fraction: 0.25, count: 1 })
    const piece = branches.find((b) => b.kind === 'fragment')!
    const leading = branches.find((b) => b.kind === 'remnant')!
    expect(leading.knots[3]! / piece.knots[3]!).toBeCloseTo(3, 12)
    expect(piece.knots[4]!).toBeGreaterThan(leading.knots[4]!)
    expect(piece.knots.at(-10)!).toBeLessThan(leading.knots.at(-10)!)
  })
  it('refines all six triggers at the first transition and keeps the root time through rejected steps', () => {
    for (const [trigger, threshold] of [
      ['time', 1.150975],
      ['pressure', 10],
      ['mass', 50],
      ['heating', 10],
      ['altitude', 93.5],
      ['temperature', 1600],
    ] as const) {
      const s = { ...split, trigger, threshold }
      const result = solve(s)
      const e = result.events[0]!
      const k = result.branches[0]!.knots
      const finer = solve(s, 0.0005)
      expect(finer.events[0]!.elapsedS).toBeCloseTo(e.elapsedS, 7)
      expect(e.elapsedS).toBe(k.at(-10))
      if (trigger === 'time') expect(e.elapsedS).toBe(threshold)
      if (trigger === 'mass') expect((k.at(-7)! * 1e6) / entry.massMg).toBeCloseTo(0.5, 10)
      if (trigger === 'temperature') expect(k.at(-2)).toBeCloseTo(1600, 7)
      if (trigger === 'altitude') expect(e.altitudeM).toBeCloseTo(93500, 6)
      if (trigger === 'pressure') expect(e.pressurePa).toBeCloseTo(10000, 6)
      if (trigger === 'heating') {
        const path = entryPath(entry)
        const flux = (i: number) =>
          referenceMaterial.heatTransfer *
          0.5 *
          standard1976.densityAt(path.altitudeAt(k[i + 1]!)) *
          k[i + 2]! ** 3
        let dose = 0
        for (let i = 10; i < k.length; i += 10)
          dose += 0.5 * (k[i]! - k[i - 10]!) * (flux(i - 10) + flux(i))
        expect(dose / 1e6).toBeCloseTo(threshold, 4)
      }
    }
    const immediate = solve({ ...split, trigger: 'temperature', threshold: 200 })
    expect(immediate.events[0]!.elapsedS).toBe(0)
    expect(immediate.branches[0]!.knots.length).toBe(10)
  })
  it('accounts for an erosion onset once and divides the same solid budget among subsequent releases', () => {
    const system = solve(combined)
    const [first, onset, ...releases] = system.events
    expect(first!.kind).toBe('split')
    expect(onset!.kind).toBe('erosion')
    expect(onset!.releasedKg).toBe(0)
    expect(onset!.elapsedS).toBe(first!.elapsedS)
    expect(releases).toHaveLength(combined.batches)
    const solid = system.branches[0]!.knots.at(-7)!
    expect(first!.releasedKg / solid).toBeCloseTo(0.35, 12)
    expect(releases.reduce((sum, e) => sum + e.releasedKg, 0) / solid).toBeCloseTo(0.35, 12)
    for (const [i, e] of releases.entries()) {
      expect(e.elapsedS).toBeGreaterThan(i ? releases[i - 1]!.elapsedS : onset!.elapsedS)
      const source = system.branches.find((b) => b.id === e.parentId)!
      const k = source.knots
      // Independently integrate F_drag v from the sampled deceleration.
      const workRate = (j: number) => k[j + 2]! * k[j + 3]! * k[j + 4]!
      let dragJ = 0
      for (let j = 10; j < k.length; j += 10)
        dragJ += ((k[j]! - k[j - 10]!) * (workRate(j) + workRate(j - 10))) / 2
      expect((1e6 * e.releasedKg) / dragJ).toBeCloseTo(combined.erosion, 4)
    }
  })
  it('retains dark physical descendants when diagnostic efficiency is zero', () => {
    const dark = fragmentFlight(entry, referenceMaterial, dust, { efficiency: 0 })
    expect(dark.events).toEqual(solve(dust).events)
    expect(dark.budget.opticalJ).toBe(0)
    expect(dark.budget.vaporizedKg).toBeGreaterThan(0)
  })
  it('rejects impossible values and pathological work requests', () => {
    for (const invalid of [
      { bins: 0 },
      { batches: 3.5 },
      { bins: 32, batches: 32 },
      { count: 0 },
      { fraction: 0 },
      { fraction: 1.01 },
      { dustFraction: -1 },
      { minDiameterUm: 91, maxDiameterUm: 90 },
      { index: Infinity },
      { erosion: -1 },
      { threshold: NaN },
    ]) {
      expect(() => solve({ ...combined, ...invalid })).toThrow()
    }
    expect(() => solve(split, 0)).toThrow()
  })
})

describe('Representative dust grains', () => {
  it('resolves a 7 µm grain below the original cutoff with a relative termination floor', () => {
    const system = solve({
      ...dust,
      minDiameterUm: 7,
      maxDiameterUm: 7,
      trigger: 'time',
      threshold: 1.15,
    })
    const b = system.branches[1]!
    expect(b.multiplicity).toBeGreaterThan(1e7)
    expect(b.knots[3]!).toBeLessThan(1e-12)
    expect(b.termination).toBe('mass-limit')
    expect(b.knots.at(-7)! / b.knots[3]!).toBeCloseTo(1e-6, 12)
    checkTransfers(system)
  })
  it.each([0.1, 1, 1 + 1e-12, 1.8, 2, 2 + 1e-12, 4])(
    'conserves number and total mass with power-law index %f',
    (index) => {
      const moments = [1, 4, 8, 32].map((bins) => {
        const binsOut = grainGroups(1e-5, 3000, 7, 90, index, bins)
        const mass = binsOut.reduce((sum, b) => sum + b.massKg * b.multiplicity, 0)
        expect(mass / 1e-5).toBeCloseTo(1, 12)
        return binsOut.reduce((sum, b) => sum + b.multiplicity, 0)
      })
      for (const n of moments) expect(n / moments[0]!).toBeCloseTo(1, 11)
      expect(grainGroups(1e-14, 3000, 7, 90, index, 8)).toEqual([
        { massKg: 1e-14, multiplicity: 1 },
      ])
    },
  )
  it('matches a simultaneous equal-fragment release at the same mass and density', () => {
    const source = { ...split, trigger: 'time' as const, threshold: 1.25, count: 64 }
    const macros = solve(source)
    const m = macros.branches[1]!.knots[3]!
    const d = equivalentDiameterM(m, 2000) * 1e6
    const grains = fragmentFlight(
      entry,
      referenceMaterial,
      { ...source, mode: 'dust', minDiameterUm: d, maxDiameterUm: d },
      { grainDensityKgM3: 2000 },
    )
    expect(grains.branches[1]!.multiplicity).toBeCloseTo(64, 9)
    expect(grains.budget.opticalJ).toBeCloseTo(macros.budget.opticalJ, 8)
    expect(grains.branches[1]!.knots.at(-10)!).toBeCloseTo(macros.branches[1]!.knots.at(-10)!, 9)
  })

  // Measure full light error at common simulated times, independent of
  // the photometric peak finder and the browser's exposure integrator.
  function profile(settings: FragmentSettings) {
    const result = new Float64Array(1500)
    for (const b of solve(settings).branches) accumulate(b, result)
    return result
  }
  function accumulate({ knots: k, multiplicity }: PhysicalBranch, out: Float64Array) {
    const end = Math.min(out.length, k.at(-10)! * 1000)
    let i = 0
    for (let j = Math.ceil(k[0]! * 1000); j < end; j++) {
      const t = j / 1000
      while (i + 20 < k.length && k[i + 10]! <= t) i += 10
      const f = (t - k[i]!) / (k[i + 10]! - k[i]!)
      out[j] = out[j]! + multiplicity * ((1 - f) * k[i + 7]! + f * k[i + 17]!)
    }
  }
  it('reduces integrated light-curve error when refining dust mass bins and erosion release batches', () => {
    function error(a: Float64Array, b: Float64Array) {
      return (
        a.reduce((total, w, i) => total + Math.abs(w - b[i]!), 0) /
        b.reduce((total, w) => total + w, 0)
      )
    }
    for (const [scenario, key] of [
      [dust, 'bins'],
      [erosion, 'batches'],
    ] as const) {
      const [low, medium, high] = [4, 8, 16].map((n) => profile({ ...scenario, [key]: n }))
      expect(error(medium!, high!)).toBeLessThan(error(low!, high!))
      expect(error(medium!, high!)).toBeLessThan(0.04)
    }
  })
})
