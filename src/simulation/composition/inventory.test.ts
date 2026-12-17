import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { breakupDefaults } from '../fragmentation'
import {
  componentSolution,
  empiricalSolution,
  numericalSolution,
  previousUtc,
  solveMotion,
  solveTrace,
  traceBytes,
  traceTransfers,
} from '../solutions'
import { fractionation, scaleInventory } from './fractionation'
import {
  compileComposition,
  compositionProfiles,
  elements,
  sumInventory,
  validateComposition,
  type Inventory,
} from './index'

const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const chicago = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
const entry = createArrivals(837294).between(start, start + 1, chicago)[0]!
const thermal = numericalSolution(solveTrace(entry, 'thermal'))
const split = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
const eight = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup: split }))
const { ci } = compositionProfiles
const fast = { fractions: ci.fractions, preferences: { ...ci.preferences, sodium: 4 } }

function positiveAndClose(value: number, expected: number) {
  expect(value).toBeGreaterThanOrEqual(0)
  expect(Math.abs(value - expected)).toBeLessThanOrEqual(expected * 1e-11)
}
function elementTotals(a: Inventory, b: Inventory, total: Inventory) {
  for (const key of elements) {
    expect(a[key]).toBeGreaterThanOrEqual(0)
    expect(b[key]).toBeGreaterThanOrEqual(0)
    positiveAndClose(a[key] + b[key], total[key])
  }
}
describe('Passive element inventories', () => {
  it('freezes an independent copy and validates fractions, including the balance', () => {
    const input = { fractions: { ...ci.fractions }, preferences: { ...ci.preferences } }
    const c = compileComposition(thermal, input)
    input.fractions.sodium = 0.4
    input.preferences.iron = 2
    expect(c.settings).toEqual(ci)
    expect(sumInventory(c.initialMg)).toBeCloseTo(entry.massMg, 11)
    expect(c.initialMg.sodium).toBeCloseTo(0.558984388289, 11)
    expect(() => validateComposition(input)).toThrow(RangeError)
    for (const recipe of Object.values(compositionProfiles)) {
      expect(validateComposition(recipe)).toEqual(recipe)
      expect(sumInventory(recipe.fractions)).toBe(1)
    }
    for (const x of [NaN, Infinity, -1, 0]) {
      expect(() =>
        validateComposition({ ...ci, preferences: { ...ci.preferences, sodium: x } }),
      ).toThrow(RangeError)
      expect(() =>
        validateComposition({ ...ci, fractions: { ...ci.fractions, sodium: x } }),
      ).toThrow(RangeError)
    }
    expect(() => compileComposition(empiricalSolution(entry)!, ci)).toThrow(RangeError)
    expect(() => compileComposition(numericalSolution(solveTrace(entry, 'classical')), ci)).toThrow(
      RangeError,
    )
    // A disconnected daughter lacks the parent's depleted inventory.
    expect(() =>
      compileComposition(componentSolution(eight, eight.system!.branches[1]!.id)!, ci),
    ).toThrow(RangeError)
  })
  it('matches uniform mass and rates at any UTC, including the core and CAMO alternatives', () => {
    for (const f of [
      thermal,
      numericalSolution(
        solveTrace(entry, 'thermal', undefined, { surfaceMassFraction: 0.25, camo: true }),
      ),
    ]) {
      const c = compileComposition(f, ci)
      expect(c.sample(start - 1)).toBeNull()
      expect(c.sample(f.endMs + 1)).toBeNull()
      expect(c.sample(f.peakMs, 'unknown')).toBeNull()
      const times = [start, start + 120.5, start + 942.841, f.peakMs, f.endMs]
      const snapshots = times.map((t) => c.sample(t))
      for (const t of times) {
        const state = f.sample(t)!
        const x = c.sample(t)!
        expect(c.sample(t, entry.id)).toEqual(x)
        for (const key of elements) {
          positiveAndClose(x.solidMg[key], state.massMg! * ci.fractions[key])
          positiveAndClose(x.rateMgS[key], state.massLossMgS! * ci.fractions[key])
        }
        elementTotals(x.solidMg, x.releasedMg, c.initialMg)
      }
      expect(times.reverse().map((t) => c.sample(t))).toEqual(snapshots.reverse())
    }
  })
  it('handles an untracked-only particle, no magnesium, dark trials and common scaling', () => {
    const experiment = {
      massMg: 750.5,
      densityKgM3: 1900,
      speedKmS: 39,
      heatMJkg: 7,
      efficiencyPercent: 0,
    }
    const f = numericalSolution(solveTrace(entry, 'experiment', experiment))
    for (const fractions of [
      { sodium: 0, magnesium: 0, iron: 0, other: 1 },
      { sodium: 0.25, magnesium: 0, iron: 0.75, other: 0 },
    ]) {
      const a = compileComposition(f, { fractions, preferences: fast.preferences })
      const b = compileComposition(f, {
        fractions,
        preferences: scaleInventory(fast.preferences, 10),
      })
      const utc = f.maxMassLossMs!
      expect(a.initialMg.sodium).toBe(fractions.sodium * experiment.massMg)
      expect(a.sample(utc)).toEqual(b.sample(utc))
      const x = a.branches[0]!.emission(utc)!
      expect(x.rateMgS.magnesium).toBe(0)
      expect(x.opticalW).toBe(0)
      expect(x.rateMgS.iron + x.rateMgS.other).toBeGreaterThan(0)
      expect(sumInventory(x.rateMgS)).toBeCloseTo(f.sample(utc)!.massLossMgS!, 10)
    }
  })
  it('satisfies the independently soluble two-species quadratic and composes across subdivisions', () => {
    const birth = { sodium: 1, magnesium: 1, iron: 0, other: 0 }
    const r = fractionation(birth, { ...ci.preferences, sodium: 2 })(0.5, 10)
    const x = (Math.sqrt(5) - 1) / 2
    expect(r.solidMg.magnesium).toBeCloseTo(x, 14)
    expect(r.solidMg.sodium).toBeCloseTo(x * x, 14)
    expect(r.rateMgS.sodium / r.rateMgS.magnesium).toBeCloseTo(2 * x, 14)
    const weights = { sodium: 0.5, magnesium: 2, iron: 6, other: 1.25 }
    const complete = fractionation(ci.fractions, weights)
    const late = fractionation(complete(0.2, 0).solidMg, weights)
    for (const remaining of [0.199, 0.05, 0.001, 1e-9, 1e-12]) {
      const direct = complete(remaining, 100)
      const then = late(remaining / 0.2, 100)
      positiveAndClose(sumInventory(direct.solidMg), remaining)
      positiveAndClose(sumInventory(direct.rateMgS), 100)
      for (const i of elements) {
        positiveAndClose(direct.solidMg[i], then.solidMg[i])
        positiveAndClose(direct.rateMgS[i], then.rateMgS[i])
      }
    }
  })
})

describe('Ownership and transfer of elements', () => {
  it('keeps escaping solids and leaves the inventory unchanged for an unreached trigger', () => {
    const region = entryRegion({ latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 }, 1400)
    const utc = Date.UTC(2026, 11, 14, 8, 0, 5, 742)
    const grazer = createArrivals(837294)
      .between(utc, utc + 1, region)
      .find((e) => e.id.endsWith('.63.-14.0'))!
    const flight = numericalSolution(solveTrace(grazer, 'thermal'))
    const c = compileComposition(flight, fast)
    const missed = compileComposition(
      numericalSolution(
        solveTrace(grazer, 'thermal', undefined, {
          breakup: { ...split, threshold: 200 },
        }),
      ),
      fast,
    )
    expect(flight.termination).toBe('exit')
    expect(sumInventory(c.budget.residualMg)).toBeCloseTo(0.02324591, 8)
    expect(c.budget.residualMg.sodium).toBeLessThan(
      ci.fractions.sodium * sumInventory(c.budget.residualMg),
    )
    elementTotals(c.budget.residualMg, c.budget.vaporizedMg, c.initialMg)
    expect(missed.budget).toEqual(c.budget)
    expect(missed.sample(flight.endMs)).toEqual(c.sample(flight.endMs))
  })
  it('depletes the eight-fragment parent and exactly transfers solid without a gas burst', () => {
    const t = start + 1150
    const comparison = compileComposition(eight, ci)
    const c = compileComposition(eight, fast)
    const a = c.branches[0]!,
      b = c.branches[1]!
    const group = c.sample(t, b.id)!
    expect(b.multiplicity).toBe(8)
    expect(c.sample(t, a.id)).toBeNull()
    expect(a.emission(t)).toBeNull()
    expect(b.emission(previousUtc(t))).toBeNull()
    expect(group.solidMg).toEqual(b.initialMg)
    expect(sumInventory(group.releasedMg)).toBe(0)
    expect(c.sample(t)!.releasedMg).toEqual(a.vaporizedMg)
    expect(c.sample(t)!.solidMg.sodium * 1000).toBeCloseTo(41.687364904, 8)
    expect((group.solidMg.sodium * 1000) / 8).toBeCloseTo(5.21092, 5)
    expect((comparison.sample(t, b.id)!.solidMg.sodium * 1000) / 8).toBeCloseTo(36.3561, 4)
    expect(group.rateMgS.sodium).toBeCloseTo(1.92983, 5)
    expect(group.rateMgS.sodium).toBeCloseTo(
      2 * compileComposition(thermal, fast).sample(t)!.rateMgS.sodium,
      9,
    )
    expect(a.terminalMg.sodium).toBeLessThan(a.sample(previousUtc(t))!.solidMg.sodium)
    expect(a.terminalMg.sodium).toBeCloseTo(group.solidMg.sodium, 14)
  })
  it('retains an instantaneous zero-duration parent endpoint at entry', () => {
    const f = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { breakup: { ...split, threshold: 0 } }),
    )
    const c = compileComposition(f, fast)
    const parent = c.branches[0]!
    expect(parent.startMs).toBe(parent.endMs)
    expect(parent.sample(start)).toBeNull()
    expect(parent.terminalMg).toEqual(c.initialMg)
    expect(c.sample(start)!.solidMg).toEqual(c.initialMg)
    expect(sumInventory(c.sample(start)!.releasedMg)).toBe(0)
  })
  it.each(['split', 'dust', 'erosion', 'combined'] as const)(
    'preserves every constituent through %s and replays after worker transfer',
    (mode) => {
      const breakup = { ...breakupDefaults(mode), fraction: 0.65 }
      const trace = solveTrace(entry, 'thermal', undefined, { breakup })
      const compact = solveMotion(entry, 'thermal', 'reference', 0, breakup)
      expect(traceBytes(compact) * 10).toBe(traceBytes(trace) * 4)
      const f = numericalSolution(structuredClone(trace))
      const c = compileComposition(f, fast)
      const replay = compileComposition(
        numericalSolution(structuredClone(trace, { transfer: traceTransfers(trace) })),
        fast,
      )
      const times = new Set([f.peakMs, f.endMs])
      expect(c.branches.length).toBeGreaterThan(1)
      if (mode !== 'split')
        expect(c.branches.some((b) => !Number.isInteger(b.multiplicity))).toBe(true)
      for (const b of c.branches) {
        elementTotals(b.terminalMg, b.vaporizedMg, b.initialMg)
        const children = c.branches.filter((v) => v.parentId === b.id)
        if (children.length)
          for (const i of elements)
            positiveAndClose(
              children.reduce((s, v) => s + v.initialMg[i], 0),
              b.terminalMg[i],
            )
        const track = componentSolution(f, b.id)!
        expect(track.branchId).toBe(b.id)
        const t = (b.startMs + b.endMs) / 2
        const s = track.sample(t)!
        const x = b.sample(t)!
        elementTotals(x.solidMg, x.releasedMg, b.initialMg)
        positiveAndClose(sumInventory(x.solidMg), s.massMg!)
        const e = b.emission(t)!
        expect(e.rateMgS).toEqual(x.rateMgS)
        expect(e.opticalW).toBe(s.opticalW)
        expect(e.speedKmS).toBe(s.speedKmS)
        expect(e.dissipationKW).toBe(s.dissipationKW)
        for (const time of [b.startMs, previousUtc(b.endMs), b.endMs, t]) times.add(time)
      }
      for (const t of times) {
        const s = f.sample(t)!
        const x = c.sample(t)!
        elementTotals(x.solidMg, x.releasedMg, c.initialMg)
        positiveAndClose(sumInventory(x.solidMg), s.massMg!)
        positiveAndClose(sumInventory(x.rateMgS), s.massLossMgS!)
        expect(replay.sample(t)).toEqual(x)
      }
      const end = c.sample(f.endMs)!
      expect(end.solidMg).toEqual(c.budget.residualMg)
      expect(end.releasedMg).toEqual(c.budget.vaporizedMg)
      positiveAndClose(sumInventory(c.budget.residualMg), f.system!.budget.residualKg * 1e6)
      positiveAndClose(sumInventory(c.budget.vaporizedMg), f.system!.budget.vaporizedKg * 1e6)
    },
  )
})
