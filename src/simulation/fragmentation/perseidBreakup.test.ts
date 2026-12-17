import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { referenceMaterial } from '../physics'
import { incident } from '../physics/perseidNumerics'
import { perseidNumericalDefinition as per } from '../showers/perseidNumerical'
import {
  motionSolution,
  numericalSolution,
  previousUtc,
  solveMotion,
  solveTrace,
} from '../solutions'
import { fragmentFlight } from './physics'
import { breakupDefaults, structuralSettings } from './settings'
import type { PhysicalSystem } from './types'

const start = Date.UTC(2026, 7, 13, 8)
const region = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
const entries = createArrivals(837294, per).between(start, start + 60_000, region)
const small = incident(0.022, 60, 50)

function balanced({ budget: b, branches }: PhysicalSystem) {
  expect((b.vaporizedKg + b.residualKg) / b.initialKg).toBeCloseTo(1, 11)
  expect(b.opticalJ / b.initialJ).toBeCloseTo(0.007 * (1 - b.residualJ / b.initialJ), 8)
  expect(Math.abs(b.thermalResidualJ) / b.initialJ).toBeLessThan(1e-6)
  expect(new Set(branches.map((x) => x.id)).size).toBe(branches.length)
  for (const branch of branches) {
    expect(branch.knots.every(Number.isFinite)).toBe(true)
    expect(['step-limit', 'time-limit']).not.toContain(branch.termination)
    if (branch.termination !== 'release' && branch.termination !== 'split') continue
    const children = branches.filter((c) => c.parentId === branch.id)
    const total = children.reduce((sum, c) => sum + c.multiplicity * c.knots[3]!, 0)
    expect(total / branch.knots.at(-7)!).toBeCloseTo(1, 11)
    for (const child of children) {
      // Time, distance and speed continuous through transfer.
      expect(child.knots.slice(0, 3)).toEqual(branch.knots.slice(-10, -7))
    }
  }
}

describe('Fast, low-mass fragmentation', () => {
  it.each([
    ['pressure', 0.5],
    ['altitude', 115],
    ['temperature', 1000],
    ['time', 0.25],
    ['heating', 0.1],
    ['mass', 50],
    ['mass', 0.01],
  ] as const)('locates %s at %f under step refinement', (trigger, threshold) => {
    const settings = { ...breakupDefaults('split'), trigger, threshold }
    const a = fragmentFlight(small, referenceMaterial, settings)
    const b = fragmentFlight(small, referenceMaterial, settings, { stepS: 0.0005 })
    balanced(a)
    balanced(b)
    expect(a.events).toHaveLength(1)
    expect(Math.abs(a.events[0]!.elapsedS - b.events[0]!.elapsedS)).toBeLessThan(1e-5)
    if (trigger === 'mass')
      expect(a.events[0]!.releasedKg / (small.massMg * 1e-6)).toBeCloseTo(threshold / 100, 10)
  })

  it('accounts for every undersized packet as one smaller physical grain', () => {
    const settings = { ...breakupDefaults('erosion'), trigger: 'altitude' as const, threshold: 115 }
    const result = fragmentFlight(small, referenceMaterial, settings)
    balanced(result)
    const grains = result.branches.filter((b) => b.kind === 'grain')
    const releases = result.events.filter((e) => e.releasedKg > 0)
    expect(releases).toHaveLength(settings.batches)
    expect(grains).toHaveLength(releases.length)
    const minimum = (Math.PI / 6) * 3000 * (settings.minDiameterUm * 1e-6) ** 3
    for (const [i, grain] of grains.entries()) {
      expect(grain.multiplicity).toBe(1)
      expect(grain.knots[3]).toBeLessThan(minimum)
      expect(grain.knots[3]).toBe(releases[i]!.releasedKg)
    }
  })
  it.each(['split', 'dust', 'erosion', 'combined'] as const)(
    'conserves %s through near-entry and unreachable releases',
    (mode) => {
      for (const [mg, speed, angle, density] of [
        [0.022, 55.9, 15, 365],
        [1, 60, 50, 2000],
        [1e6, 63.7, 90, 2000],
      ] as const) {
        const ray = incident(mg, speed, angle)
        const material = { ...referenceMaterial, bulkDensityKgM3: density }
        for (const threshold of [119, 0]) {
          const flight = fragmentFlight(ray, material, {
            ...breakupDefaults(mode),
            trigger: 'altitude',
            threshold,
          })
          balanced(flight)
          expect(flight.events.length > 0).toBe(threshold === 119)
        }
      }
    },
  )
  it.each(['split', 'dust', 'erosion', 'combined', 'mixed'] as const)(
    'preserves %s branch identities, peaks and light on the sky and in the inspector',
    (mode) => {
      const entry = entries[0]!
      const settings =
        mode === 'mixed'
          ? structuralSettings(entry, mode, 'mixture')!
          : { ...breakupDefaults(mode), trigger: 'altitude' as const, threshold: 115 }
      const trace = solveTrace(entry, 'thermal', undefined, {
        profile: 'mixture',
        breakup: settings,
      })
      const sky = motionSolution(solveMotion(entry, 'thermal', 'mixture', 0, settings))
      const full = numericalSolution(trace)
      expect(sky.system!.events).toEqual(full.system!.events)
      expect(sky.system!.budget).toEqual(full.system!.budget)
      expect(sky.light).toEqual(full.light)
      expect(sky.system!.branches.map((b) => b.id)).toEqual(full.system!.branches.map((b) => b.id))
      if (mode !== 'mixed') expect(sky.system!.branches.length).toBeGreaterThan(1)
      for (const b of sky.system!.branches) {
        for (const ms of [previousUtc(b.startMs), b.startMs, b.peakMs, b.endMs])
          expect(sky.sampleMotion(ms)).toEqual(full.sampleMotion(ms))
      }
    },
  )
  it('rejects a fragmented calculation that exceeds its work budget', () => {
    // Force a long grazing ray, a split at entry and a tiny diagnostic
    // step. A budget exception must never be consumed as a partial trace.
    const settings = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 0 }
    expect(() =>
      fragmentFlight(incident(1, 60, 2), referenceMaterial, settings, { stepS: 0.00001 }),
    ).toThrow(/step budget/)
  }, 20000)
})
