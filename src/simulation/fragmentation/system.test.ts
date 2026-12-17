import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { equivalentDiameterM } from '../physics/body'
import {
  componentSolution,
  motionSolution,
  numericalSolution,
  previousUtc,
  solveMotion,
  solveTrace,
  traceBytes,
  traceTransfers,
} from '../solutions'
import { breakupDefaults } from './settings'
import type { FragmentSettings } from './types'

const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const chicago = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
const entry = createArrivals(837294).between(start, start + 1, chicago)[0]!
const control = numericalSolution(solveTrace(entry, 'thermal'))
const split: FragmentSettings = {
  ...breakupDefaults('split'),
  trigger: 'time',
  threshold: 1.15,
  count: 8,
  fraction: 1,
}
const solve = (breakup: FragmentSettings) =>
  numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))

describe('Shared physical event sampling', () => {
  it('retains the intact photometry when no threshold is crossed', () => {
    const f = solve({ ...split, threshold: 100 })
    expect(f.system!.branches).toHaveLength(1)
    expect(f.system!.events).toHaveLength(0)
    expect(f.light).toEqual(control.light)
    expect(f.evaporationMs).toBe(control.evaporationMs)
    for (const t of [start, start + 456.789, control.peakMs, control.endMs]) {
      expect(f.sampleMotion(t)).toEqual(control.sampleMotion(t))
      expect(f.sample(t)?.temperatureK).toBe(control.sample(t)?.temperatureK)
    }
    expect(componentSolution(control, 'absent')).toBeNull()
  })

  it('owns a split exactly once and recovers the eight-piece Chicago experiment', () => {
    const f = solve(split)
    const [parent, daughters] = f.system!.branches
    const t = start + 1150
    expect(daughters!.multiplicity).toBe(8)
    expect(parent!.endMs).toBe(t)
    expect(daughters!.startMs).toBe(t)
    expect(parent!.sampleMotion(t)).toBeNull()
    expect(daughters!.sampleMotion(previousUtc(t))).toBeNull()
    expect(f.sampleMotion(t)).toEqual(daughters!.sampleMotion(t))
    const whole = f.sample(t)!,
      group = componentSolution(f, daughters!.id)!.sample(t)!
    expect(whole.components).toHaveLength(1)
    expect(whole.opticalW).toBeCloseTo(2 * control.sample(t)!.opticalW, 8)
    expect(whole.massMg).toBeCloseTo(control.sample(t)!.massMg!, 9)
    expect(whole.temperatureK).toBeNull()
    expect(whole.diameterMm).toBeNull()
    expect(group.temperatureK).toBeCloseTo(control.sample(t)!.temperatureK!, 9)
    expect(group.diameterMm).toBeCloseTo(
      equivalentDiameterM((group.massMg! * 1e-6) / 8, 2000) * 1000,
      10,
    )
    const original = componentSolution(f, parent!.id)!
    expect(original.sample(original.endMs)).toBeNull()
    expect(original.peakMs).toBe(previousUtc(t))
    expect(original.sample(original.peakMs)?.opticalW).toBe(original.light.peak?.opticalW)
    expect(f.light.peak!.opticalW).toBeCloseTo(2915.22, 1)
    expect(f.light.fwhmS! * 1000).toBeCloseTo(82.79, 1)
    expect((f.light.energy95S! - f.light.energy05S!) * 1000).toBeCloseTo(296.22, 1)
    expect(f.light.opticalJ).toBeCloseTo(480.731, 3)
    expect(f.light.opticalJ).toBe(f.system!.budget.opticalJ)
  })

  it.each(['split', 'dust', 'erosion', 'combined'] as const)(
    'matches the complete compact %s sky on transfer, fractional queries and replay',
    (mode) => {
      const breakup = { ...breakupDefaults(mode), fraction: 0.65 }
      const diagnostic = solveTrace(entry, 'thermal', undefined, { profile: 'mixture', breakup })
      const sky = solveMotion(entry, 'thermal', 'mixture', 0, breakup)
      expect(traceBytes(sky) * 10).toBe(traceBytes(diagnostic) * 4)
      const before = numericalSolution(structuredClone(diagnostic))
      const f = numericalSolution(
        structuredClone(diagnostic, { transfer: traceTransfers(diagnostic) }),
      )
      const g = motionSolution(structuredClone(sky, { transfer: traceTransfers(sky) }))
      expect(traceBytes(diagnostic)).toBe(0)
      expect(() => motionSolution(sky)).toThrow()
      expect(() => numericalSolution(diagnostic)).toThrow()
      expect(g.light).toEqual(f.light)
      expect(g.system!.budget).toEqual(f.system!.budget)
      expect(f.system!.branches.length).toBeGreaterThan(1)
      expect(f.endMs).toBe(Math.max(...f.system!.branches.map((b) => b.endMs)))
      expect(f.sample(f.peakMs)!.opticalW).toBeCloseTo(f.light.peak!.opticalW, 8)
      const instants = [
        start - 0.125,
        start,
        start + 12.75,
        f.peakMs,
        f.peakMs + 0.125,
        f.endMs,
        f.endMs + 0.01,
      ]
      for (const b of f.system!.branches) {
        instants.push(
          previousUtc(b.startMs),
          b.startMs,
          b.endMs,
          b.peakMs,
          (b.startMs + b.endMs) / 2,
        )
      }
      for (const t of instants.reverse()) {
        expect(g.sampleMotion(t)).toEqual(f.sampleMotion(t))
        expect(f.sample(t)).toEqual(before.sample(t))
        const x = f.sample(t)
        if (!x) continue
        const live = f.system!.branches.map((b) => b.sampleMotion(t)).filter((m) => !!m)
        expect(x.components).toEqual(live)
        expect(x.massMg! + x.vaporizedMg!).toBeCloseTo(entry.massMg, 8)
        expect(x.intensity).toBeCloseTo(
          live.reduce((n, p) => n + p.intensity, 0),
          12,
        )
      }
      expect(f.sample(f.endMs)!.massMg!).toBeCloseTo(f.system!.budget.residualKg * 1e6, 10)
      expect(f.sample(f.endMs)!.vaporizedMg!).toBeCloseTo(f.system!.budget.vaporizedKg * 1e6, 9)
    },
  )

  it('retains leading geometry, independent grain lag and one temperature per representative', () => {
    const f = solve({
      ...breakupDefaults('dust'),
      minDiameterUm: 7,
      maxDiameterUm: 90,
      fraction: 0.33,
    })
    const at = f.peakMs
    const parts = f
      .system!.branches.map((b) => componentSolution(f, b.id)!)
      .filter((s) => s.sample(at))
    const values = parts.map((s) => s.sample(at)!)
    const lead = values.reduce((x, y) => (x.lagM < y.lagM ? x : y))
    const tail = values.reduce((x, y) => (x.lagM > y.lagM ? x : y))
    const x = f.sample(at)!
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every((p) => p.system === undefined)).toBe(true)
    expect(x.velocity).toEqual(lead.velocity)
    expect(x.position).toEqual(lead.position)
    expect(tail.separationM).toBeGreaterThan(0)
    expect(x.separationM).toBeCloseTo(tail.lagM - lead.lagM, 8)
    expect(x.temperatureK).toBeNull()
    expect(x.opticalW).toBeCloseTo(
      values.reduce((n, y) => n + y.opticalW, 0),
      9,
    )
    expect(x.opticalW).toBeLessThan(parts.reduce((n, y) => n + y.light.peak!.opticalW, 0))
  })

  it('keeps dark trials physical, including an immediate transfer', () => {
    const trial = { speedKmS: 35, massMg: 55, efficiencyPercent: 0, heatMJkg: 6, densityKgM3: 2000 }
    const f = numericalSolution(
      solveTrace(entry, 'experiment', trial, { breakup: { ...split, threshold: 0 } }),
    )
    expect(f.light.peak).toBeNull()
    expect(f.light.intervals).toEqual([])
    expect(f.light.energy05S).toBeNull()
    expect(f.sample(start)?.components).toHaveLength(1)
    expect(f.sample(start)?.massMg).toBeCloseTo(55, 9)
    expect(f.sample(start + 100)?.opticalW).toBe(0)
    expect(f.sample(f.endMs)!.vaporizedMg!).toBeGreaterThan(0)
  })

  it('rejects incompatible thermal assumptions and classical breakup', () => {
    expect(() => solveTrace(entry, 'classical', undefined, { breakup: split })).toThrow()
    expect(() => solveMotion(entry, 'classical', 'reference', 0, split)).toThrow()
    expect(() => solveTrace(entry, 'thermal', undefined, { breakup: split, camo: true })).toThrow()
    expect(() =>
      solveTrace(entry, 'thermal', undefined, { breakup: split, surfaceMassFraction: 0.25 }),
    ).toThrow()
  })

  it('locates the immediately preceding UTC on either side of the Unix epoch', () => {
    expect(previousUtc(start)).toBeLessThan(start)
    expect(previousUtc(-start)).toBeLessThan(-start)
    expect(previousUtc(0)).toBe(-Number.MIN_VALUE)
    expect(previousUtc(1)).toBe(1 - Number.EPSILON / 2)
  })
})
