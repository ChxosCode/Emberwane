import { describe, expect, it } from 'vitest'
import { leaveOneOut, materialTrials, summarizeMeteors } from './calibration'
import { referenceMaterial } from './index'
import {
  development,
  reporting,
  formatTrial,
  sensitivityCases,
  summarizeTrials,
  thermalTrial,
} from './sensitivity'

describe('Thermal material study', () => {
  const event = development[0]!
  it('reproduces the reference at one draw and never resamples the reporting night for influence', () => {
    expect(development).toHaveLength(6)
    expect(reporting).toHaveLength(8)
    const rows = development.map((e) => materialTrials(e, 'reference', 16))
    expect(rows.every((e) => e.draws === 1)).toBe(true)
    const { summary, expectedRms } = summarizeMeteors(rows)
    expect(summary.lightMatches).toBe(493)
    expect(summary.trackMatches).toBe(516)
    expect(summary.metrics?.deltaKm).toBeCloseTo(-5.44, 2)
    expect(summary.metrics?.delayMs).toBeCloseTo(290, 1)
    expect(expectedRms).toBeCloseTo(2.916, 3)
    expect(leaveOneOut(rows)?.low).toBeCloseTo(2.57, 2)
    const held = materialTrials(reporting[0]!, 'reference', 1)
    expect(() => leaveOneOut([...rows, held])).toThrow(RangeError)
  })
  it('matches equal projected areas, and changing only efficiency scales emitted energy', () => {
    const cases = sensitivityCases()
    const trial = (name: string) =>
      thermalTrial(
        event,
        cases.find((c) => c.name === name)!,
      )
    const shaped = trial('Shape 1.6')
    const sphere = trial('Equal-area sphere')
    expect(shaped.metrics!.magRms).toBeCloseTo(sphere.metrics!.magRms, 8)
    expect(shaped.lagRmsM).toBeCloseTo(sphere.lagRmsM!, 8)
    const standard = thermalTrial(event, { name: 'reference', material: referenceMaterial })
    const brighter = trial('Efficiency 1.4%')
    expect(brighter.metrics!.opticalJ).toBeCloseTo(2 * standard.metrics!.opticalJ, 8)
    expect(brighter.metrics!.deltaMag - standard.metrics!.deltaMag).toBeCloseTo(
      -2.5 * Math.log10(2),
      8,
    )
    expect(brighter.lagRmsM).toBe(standard.lagRmsM)
  })
  it('retains all draws and withholds an incomplete channel even when its peers are complete', () => {
    const record = reporting.find((e) => e.code === '22c12277')!
    const mixed = materialTrials(record, 'mixture', 16)
    expect(mixed.summary.lightMatches).toBe(400)
    expect(mixed.summary.trackMatches).toBe(830)
    expect(mixed.summary.trackTotal).toBe(832)
    expect(mixed.spread!.high).toBeGreaterThan(mixed.spread!.low)
    const complete = materialTrials(record, 'reference', 1)
    const joint = summarizeTrials([mixed.summary, complete.summary])
    expect(joint.lagRmsM).toBeNull()
    expect(formatTrial(joint).joint).toBe('incomplete')
    const dark = { ...complete.summary, metrics: null, lightMatches: 0 }
    expect(summarizeTrials([complete.summary, dark]).metrics).toBeNull()
  })
  it('uses stable indexed draws and refuses malformed draw counts', () => {
    const sampled = () => materialTrials(event, 'variable', 3)
    expect(sampled()).toEqual(sampled())
    for (const n of [NaN, 0, 1.1, 257])
      expect(() => materialTrials(event, 'variable', n)).toThrow(RangeError)
  })
})
