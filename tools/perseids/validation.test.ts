import { describe, expect, it } from 'vitest'
import {
  checkProtocol,
  match,
  passes,
  seededAudit,
  validateGeometry,
  type Observation,
} from './validation'
import report from '../../docs/perseids/flight-validation.json'
import protocol from '../../docs/perseids/flight-protocol.json'
import sources from '../../docs/perseids/flight-sources.json'

describe('PER independent flight comparison', () => {
  const row: Observation = [-1, 110, 100, 95, 2 / 3, 0.33, 50, 60, 58.7]

  it('conditions on magnitude, speed and angle without feeding target geometry into the model', () => {
    const result = match(row, 0)
    expect(result.trials).toHaveLength(protocol.trialsPerObservation)
    expect(match([-1, 116, 105, 94, 0.5, 1, 50, 60, 58.7], 0).trials).toEqual(result.trials)
    expect(match(row, 1).trials).not.toEqual(result.trials)
    expect(match([-1, 121, 120, 94, 0.1, 1, 50, 60, 58.7], 0).supported).toBe(false)
    expect(match([-1, 110, 100, 95, 2 / 3, 0.33, 50, 60, 65], 0).supported).toBe(false)
  })

  it('fails incomplete comparisons and enforces each preregistered median limit', () => {
    expect(passes([2, -2, 2, -0.05, 0.2])).toBe(true)
    for (const i of [0, 1, 2, 3, 4]) {
      const errors = [2, 2, 2, 0.05, 0.2]
      errors[i]! *= -1.01
      expect(passes(errors)).toBe(false)
    }
    const small = validateGeometry([row])
    expect(small.pass).toBe(false)
    expect(small.bins.map((b) => b.matched)).toEqual([0, 1, 0])
  })

  it('rechecks all primary bins against the frozen calibration and untouched validation source', () => {
    expect(checkProtocol()).toBe(report.calibrationSha256)
    expect(report.protocol).toEqual(protocol)
    expect(protocol).toMatchObject({
      trainingYears: [2022, 2023, 2024],
      validationYear: 2025,
      primaryMagnitudeEdges: [-4, -2, 0, 2],
      minimumAngleDeg: 15,
      minimumMatchedCount: 100,
      trialsPerObservation: 8,
      seedPrefix: 'PER.1.flight-holdout.2025',
    })
    expect(report.source).toEqual(sources.files.find((s) => s.role === 'validation'))
    expect(report.geometry.accepted).toBe(27_246)
    expect(report.geometry.bins.map((b) => b.matched)).toEqual([5571, 16605, 3407])
    expect(report.geometry.pass).toBe(true)
    for (const [i, b] of report.geometry.bins.entries()) {
      expect([b.low, b.high]).toEqual(protocol.primaryMagnitudeEdges.slice(i, i + 2))
      expect(b.matched).toBe(b.accepted - b.unsupported)
      expect(b.matched).toBeGreaterThanOrEqual(protocol.minimumMatchedCount)
      expect(b.pass).toBe(true)
      const errors = b.modeled.map((q, k) => {
        const obs = b.observed[k]![1]!
        return (q[1]! - obs) / (k === 4 ? obs : 1)
      })
      expect(passes(errors)).toBe(true)
      for (const [j, e] of errors.entries()) expect(e).toBeCloseTo(b.medianErrors[j]!, 5)
    }
  })

  it('reproduces guard statistics from independent physical crossings with scatter enabled', () => {
    const { all, byAngle, byMagnitude } = seededAudit()
    expect(all.entries).toBe(all.complete + all.dark + all.grazers)
    expect(all.guarded).toBeGreaterThan(0)
    for (const k of [
      'entries',
      'complete',
      'grazers',
      'dark',
      'guarded',
      'minimumSpan',
      'peakFractionClips',
      'rolled',
      'rawOnsetAboveCeiling',
    ] as const) {
      expect(all[k]).toBe(report.seeded.all[k])
      for (const groups of [byAngle, byMagnitude])
        expect(groups.reduce((n, g) => n + g[k], 0)).toBe(all[k])
    }
    for (const [i, m] of all.dimmingMag!.entries())
      expect(m).toBeCloseTo(report.seeded.all.dimmingMag[i]!, 5)
  })
})
