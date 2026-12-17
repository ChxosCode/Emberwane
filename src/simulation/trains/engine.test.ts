import { describe, expect, it } from 'vitest'
import {
  ecefDirectionToEnu,
  ecefToGeodetic,
  enuDirectionToEcef,
  enuToEcef,
} from '../../astronomy/earth'
import { dot, magnitude, subtract } from '../../astronomy/vector'
import { createArrivals, entryRegion } from '../arrivals'
import { compileComposition, compositionProfiles, elements, sumInventory } from '../composition'
import { breakupDefaults } from '../fragmentation'
import { flightObserver } from '../flights/observer'
import { scale } from '../physics/path'
import { numericalSolution, solveTrace } from '../solutions'
import { field, stride } from './deposition'
import {
  compileTrain,
  inBand,
  sampleTrain,
  trainCurve,
  trainHistory,
  defaultTrain,
  windProfiles,
  windAt,
} from './index'

const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const observer = flightObserver(site)
const thermal = numericalSolution(solveTrace(entry, 'thermal'))
const erosion = numericalSolution(
  solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('erosion') }),
)
const ci = compositionProfiles.ci
const fast = { ...ci, preferences: { ...ci.preferences, sodium: 4 } }
const model = compileComposition(erosion, ci)
const record = compileTrain(model)
const at = epoch + 100000
const still = { ...defaultTrain, wind: windProfiles.still }

describe('Atmospheric deposition', () => {
  it('weights the time and position of each packet by vapor release', () => {
    const c = compileComposition(thermal, fast)
    const r = compileTrain(c, 1e6)
    expect(r.count).toBe(1)
    const durationMs = r.endMs - r.entryMs
    const early = sumInventory(c.sample(r.entryMs + durationMs / 2)!.releasedMg)
    const total = sumInventory(c.budget.vaporizedMg)
    const weight = (0.25 * early + 0.75 * (total - early)) / total
    const a = r.deposits
    expect(weight).toBeGreaterThan(0.5)
    expect(a[field.utc]!).toBeCloseTo(r.entryMs + weight * durationMs, 3)
    expect(a[field.center]!).toBeCloseTo(weight * a[field.d1]!, 10)
  })
  it('closes the vapor and kinetic energy budgets of grouped grains, with bounded storage', () => {
    const r = compileTrain(compileComposition(erosion, fast), 1)
    expect(r.count).toBeLessThanOrEqual(8192)
    expect(r.bytes).toBe(r.count * stride * Float64Array.BYTES_PER_ELEMENT)
    expect(r.branchIds).toEqual(model.branches.map((b) => b.id))
    expect(r.energyJ).toBeCloseTo(
      erosion.system!.budget.initialJ - erosion.system!.budget.residualJ,
      7,
    )
    const c = compileComposition(erosion, fast)
    const a = inBand(r, -1, 85),
      b = inBand(r, 85, 95),
      d = inBand(r, 95, 121)
    for (const name of elements) {
      expect(r.depositedMg[name]).toBeCloseTo(c.budget.vaporizedMg[name], 10)
      expect(a[name] + b[name] + d[name]).toBeCloseTo(r.depositedMg[name], 10)
    }
    for (let i = 0; i < r.deposits.length; i += stride) {
      const get = (n: number) => r.deposits[i + n]!
      if (!(
        get(field.start) <= get(field.utc) &&
        get(field.utc) <= get(field.end) &&
        get(field.d0) <= get(field.center) &&
        get(field.center) <= get(field.d1) &&
        get(field.energyJ) >= 0 &&
        elements.every((name) => get(field[name]) >= 0)
      ))
        throw new Error('Packet outside source bounds')
    }
  })
  it.each([0, 1.15])('does not emit the transferred parent mass at a %ss split', (threshold) => {
    const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold }
    const f = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
    const c = compileComposition(f, fast)
    const r = compileTrain(c)
    const parent = c.branches[0]!
    const t = parent.endMs
    expect(t).toBe(epoch + threshold * 1000)
    const x = sampleTrain(r, t, defaultTrain, observer, 0)
    for (const name of elements) {
      expect(x.activeMg[name]).toBeCloseTo(parent.vaporizedMg[name], 11)
      expect(r.depositedMg[name]).toBeCloseTo(c.budget.vaporizedMg[name], 10)
    }
    expect(x.segments.every((s) => s.branchId === parent.id)).toBe(true)
    expect(
      sampleTrain(r, t + 50, defaultTrain, observer, 0).segments.some(
        (s) => s.branchId !== parent.id,
      ),
    ).toBe(true)
  })
  it('stops at a grazing exit, retains escaping solids and labels interrupted flights', () => {
    const utc = Date.UTC(2026, 11, 14, 8, 0, 5, 742)
    const region = entryRegion({ latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 }, 1400)
    const grazer = createArrivals(837294)
      .between(utc, utc + 1, region)
      .find((e) => e.id.endsWith('.63.-14.0'))!
    const flight = numericalSolution(solveTrace(grazer, 'thermal'))
    expect(flight.termination).toBe('exit')
    const c = compileComposition(flight, fast)
    const r = compileTrain(c)
    expect(sumInventory(r.depositedMg)).toBeCloseTo(
      grazer.massMg - sumInventory(c.budget.residualMg),
      10,
    )
    expect(sumInventory(inBand(r, 0, 121))).toBeCloseTo(sumInventory(r.depositedMg), 10)
    expect(r.partial).toBe(false)
    const limited = compileTrain(compileComposition({ ...thermal, termination: 'time-limit' }, ci))
    expect(limited.partial).toBe(true)
  })
  it('clips a forming packet to the head and survives replay after structured cloning', () => {
    const r = compileTrain(compileComposition(thermal, fast))
    const t = epoch + 1010.25
    const x = sampleTrain(r, t, still, observer, 0)
    const end = enuToEcef(x.segments.at(-1)!.endEnu, site)
    const trueEnd = thermal.sampleMotion(t)!.position
    expect(magnitude(subtract(end, trueEnd))).toBeLessThan(0.00005)
    expect(dot(subtract(end, trueEnd), r.directionEcef)).toBeLessThan(0.000001)
    expect(sumInventory(x.activeMg)).toBeLessThan(sumInventory(r.depositedMg))
    const copy = structuredClone(r)
    sampleTrain(copy, at, defaultTrain, observer, 0.2)
    expect(sampleTrain(copy, t, still, observer, 0)).toEqual(x)
  })
})

describe('Intrinsic train signal', () => {
  it('never creates a persistent signal without tracked metals and separates head efficiency', () => {
    const trial = {
      massMg: 750.5,
      densityKgM3: 1900,
      speedKmS: 39,
      heatMJkg: 7,
      efficiencyPercent: 0,
    }
    const dark = numericalSolution(solveTrace(entry, 'experiment', trial))
    expect(dark.peakIntensity).toBe(0)
    const r = compileTrain(
      compileComposition(dark, {
        ...ci,
        fractions: { sodium: 0, magnesium: 0, iron: 0, other: 1 },
      }),
    )
    const curve = trainCurve(r, r.endMs, defaultTrain)
    expect(curve.afterglow).toBeGreaterThan(0)
    expect(curve.persistent).toBe(0)
    expect(
      trainCurve(compileTrain(compileComposition(dark, ci)), r.endMs, defaultTrain).persistent,
    ).toBeGreaterThan(0)
    const dim = sampleTrain(r, at, { ...defaultTrain, afterglow: 0 }, observer, 0)
    expect(dim.flux).toBe(0)
    expect(dim.segments).toHaveLength(0)
    expect(dim.centroid).toBeNull()
    expect(dim.minHeightKm).toBeNull()
    expect(sumInventory(dim.activeMg)).toBeGreaterThan(0)
  })
  it('separates rapid decay, delayed chemistry, atmospheric response and source colors', () => {
    const t = record.endMs
    const start = trainCurve(record, t, defaultTrain)
    const few = trainCurve(record, t + 10000, defaultTrain)
    const late = trainCurve(record, t + 300000, defaultTrain)
    expect(start.afterglow).toBeGreaterThan(start.persistent)
    expect(few.afterglow / start.afterglow).toBeCloseTo(Math.exp(-10 / defaultTrain.afterglowS), 13)
    expect(few.persistent).toBeGreaterThan(start.persistent)
    expect(late.persistent).toBeLessThan(few.persistent)
    const dry = trainCurve(record, t, { ...defaultTrain, ozone: 0 })
    expect(dry.afterglow).toBe(start.afterglow)
    expect(dry.persistent).toBe(0)
    expect(trainCurve(record, t, { ...defaultTrain, centerKm: 105 }).light).toBeLessThan(
      start.light,
    )
    const green = sampleTrain(record, at, { ...still, persistent: 0 }, observer, 0).segments.find(
      (s) => s.core,
    )!.color
    const orange = sampleTrain(record, at, { ...still, afterglow: 0 }, observer, 0).segments.find(
      (s) => s.core,
    )!.color
    expect(green[1]).toBeGreaterThan(green[0])
    expect(orange[0]).toBeGreaterThan(orange[1])
    for (const [r, g, b] of [green, orange])
      expect(0.212639 * r + 0.715169 * g + 0.072192 * b).toBeCloseTo(1, 5)
  })
  it('matches the per-packet curve before, during and after deposition', () => {
    for (const s of [
      defaultTrain,
      { ...defaultTrain, riseS: 90, decayS: 10, afterglowS: 0.2 },
      { ...defaultTrain, afterglow: 0, ozone: 0 },
    ]) {
      const curve = trainHistory(record, s)
      for (const t of [
        at,
        epoch - 1000,
        epoch + 876.125,
        record.endMs,
        record.endMs + 0.001,
        at + 1800000,
        epoch,
      ]) {
        const expected = trainCurve(record, t, s)
        for (const k of ['light', 'afterglow', 'persistent'] as const) {
          expect(Math.abs(curve(t)[k] - expected[k])).toBeLessThanOrEqual(
            expected[k] * 1e-11 + 1e-300,
          )
        }
      }
    }
  })
})

describe('Transport and measurement', () => {
  it('moves endpoints in their own local frames and preserves source geometry', () => {
    const east = { ...still, wind: windProfiles.east }
    const a = sampleTrain(record, at, east, observer, 0)
    const b = sampleTrain(record, at + 10000, east, observer, 0)
    const x = a.segments.find((s) => s.core)!
    const y = b.segments.find((s) => s.branchId === x.branchId && s.heightKm === x.heightKm)!
    expect(x.originalStartEnu).toEqual(y.originalStartEnu)
    const delta = enuDirectionToEcef(subtract(y.startEnu, x.startEnu), site)
    const base = ecefToGeodetic(enuToEcef(x.originalStartEnu, site))
    const local = ecefDirectionToEnu(delta, base)
    expect(local.x).toBeCloseTo(0.3, 10)
    expect(local.y).toBeCloseTo(0, 10)
    expect(local.z).toBeCloseTo(0, 10)
    expect(y.sigmaM ** 2 - x.sigmaM ** 2).toBeCloseTo(2 * east.diffusivity * 10, 8)
    const quiet = sampleTrain(record, at, still, observer, 0)
    const shear = sampleTrain(record, at, defaultTrain, observer, 0)
    expect(quiet.displacementM).toBe(0)
    expect(quiet.intrinsic).toBe(shear.intrinsic)
    expect(shear.lengthKm).toBeGreaterThan(quiet.lengthKm)
    expect(shear.extentDeg).toBeGreaterThan(quiet.extentDeg)
    expect(windAt(defaultTrain.wind, 78)).toEqual(defaultTrain.wind[0])
    expect(windAt(defaultTrain.wind, 87.5)).toEqual({ eastMS: 5, northMS: -2.5 })
    expect(windAt(defaultTrain.wind, 101)).toEqual(defaultTrain.wind[2])
  })
  it('spreads the received flux while preserving total light and containing the luminous core', () => {
    const compact = sampleTrain(record, at, { ...still, diffusivity: 0 }, observer, 0)
    const spread = sampleTrain(record, at, still, observer, 0)
    expect(compact.sigmaM).toBeCloseTo(still.radiusM, 10)
    expect(spread.sigmaM).toBeGreaterThan(compact.sigmaM)
    expect(spread.flux).toBe(compact.flux)
    expect(spread.peakSurface).toBeLessThan(compact.peakSurface)
    expect(spread.brightest).not.toBeNull()
    expect(spread.segments.reduce((n, s) => n + s.flux, 0)).toBeCloseTo(spread.flux, 12)
    expect(spread.segments.reduce((n, s) => (s.core ? n + s.flux : n), 0)).toBeGreaterThanOrEqual(
      0.98 * spread.flux,
    )
    expect(spread.lengthKm).toBeGreaterThan(spread.maxHeightKm! - spread.minHeightKm!)
  })
  it('applies range, the horizon, extinction and the supplied mask once', () => {
    const clear = sampleTrain(record, at, still, observer, 0)
    const distant = {
      ...observer,
      direction(p: Parameters<typeof observer.direction>[0]) {
        const { enu, occluded } = observer.direction(p)
        return { enu: scale(enu, 2), occluded }
      },
    }
    expect(sampleTrain(record, at, still, distant, 0).flux).toBeCloseTo(clear.flux / 4, 12)
    const attenuated = sampleTrain(record, at, still, observer, 0.2)
    expect(attenuated.flux).toBeLessThan(clear.flux)
    const masked = sampleTrain(
      record,
      at,
      still,
      observer,
      0.2,
      (dir) => dir.altitudeDeg < clear.centroid!.altitudeDeg,
    )
    expect(masked.flux).toBeGreaterThan(0)
    expect(masked.flux).toBeLessThan(attenuated.flux)
    const farSite = flightObserver({
      latitudeDeg: -site.latitudeDeg,
      longitudeDeg: site.longitudeDeg + 180,
      elevationM: 0,
    })
    for (const blocked of [
      sampleTrain(record, at, still, farSite, 0),
      sampleTrain(record, at, still, observer, 0, () => true),
    ]) {
      expect(blocked.flux).toBe(0)
      expect(blocked.segments).toHaveLength(0)
      expect(blocked.intrinsic).toBe(clear.intrinsic)
      expect(blocked.activeMg).toEqual(clear.activeMg)
    }
  })
  it('validates the controls and rejects inverted height bands', () => {
    expect(() => compileTrain(model, 0)).toThrow(RangeError)
    expect(() => inBand(record, 99, 85)).toThrow(RangeError)
    expect(() => trainCurve(record, at, { ...still, riseS: 0 })).toThrow(RangeError)
    expect(() => trainHistory(record, { ...still, diffusivity: -1 })).toThrow(RangeError)
    expect(() => sampleTrain(record, NaN, still, observer, 0)).toThrow(RangeError)
    expect(() => sampleTrain(record, at, still, observer, -1)).toThrow(RangeError)
  })
})
