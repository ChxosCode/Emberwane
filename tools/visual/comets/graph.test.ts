import { expect, it } from 'vitest'
import {
  graphDates,
  graphOffset,
  graphScale,
  graphValue,
  magnitudeDifference,
  observingMethod,
  sampleSummary,
} from './graph'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { cometCatalog } from '../../../src/astronomy/comets/catalog'
import { activityAt } from '../../../src/astronomy/comets/activity'
import { observations } from '../../../src/astronomy/comets/photometry'

it('describes comparison direction using the original numbers and distinguishes sparse checks', () => {
  const corrected = observations.find((o) => o.utcMs === Date.parse('2007-01-22T18:56:09Z'))!
  expect(corrected.magnitude).toBe(0.8)
  expect(sampleSummary(corrected)).toBe('Median · 3 estimates · 2 observers · 3 observer-days')
  expect(observingMethod(corrected)).toBe('Unaided eye · In focus')
  const model = activityAt(corrected.id, corrected.utcMs)!
  expect(magnitudeDifference(model.magnitude, corrected.magnitude)).toBe('Model 1.2 mag brighter')
  expect(magnitudeDifference(0.16, 0.04)).toBe('Model 0.1 mag fainter')
  expect(magnitudeDifference(-2.05, -2.06)).toBe('Within 0.05 mag')
  expect(sampleSummary({ ...corrected, estimateCount: 1, observerCount: 1, observerDays: 1 })).toBe(
    'Single estimate',
  )
  expect(
    sampleSummary(observations.find((o) => o.utcMs === Date.parse('1997-03-18T05:16:48Z'))!),
  ).toBe('Median · 3 estimates · 1 observer')
  for (const s of observations) {
    expect(s.observerCount).toBeGreaterThan(0)
    expect(s.observerDays).toBeGreaterThanOrEqual(s.observerCount)
    expect(s.estimateCount).toBeGreaterThanOrEqual(s.observerDays)
    expect(s.instruments.length).toBeGreaterThan(0)
  }
})

it('samples the closed interval and includes off-grid observations exactly once', () => {
  const step = MS_PER_DAY / 4
  expect(graphDates(0, MS_PER_DAY - 1, [200, -1, 200, step, MS_PER_DAY])).toEqual([
    0,
    200,
    step,
    2 * step,
    3 * step,
    MS_PER_DAY - 1,
  ])
  expect(graphOffset(MS_PER_DAY - 1, -0.2)).toBe(0)
  expect(graphOffset(MS_PER_DAY - 1, 0.5)).toBe(MS_PER_DAY / 2)
  expect(graphOffset(MS_PER_DAY - 1, 1)).toBe(MS_PER_DAY - 1)
})

it('places brighter magnitudes and larger apparent sizes higher on the graph', () => {
  const mag = graphScale('magnitude', [-5.4, 0.2, 11.5])
  expect(mag.y(-5.4)).toBeLessThan(mag.y(11.5))
  expect(mag.y(-5.4)).toBeGreaterThanOrEqual(0)
  expect(mag.y(11.5)).toBeLessThanOrEqual(1)
  const diameter = graphScale('comaDiameterDeg', [0, 0.001, 0.0047])
  expect(diameter.y(0.0047)).toBeLessThan(diameter.y(0.001))
  expect(graphValue('comaDiameterDeg', 0.031)).toBe('0.031°')
  expect(graphValue('scatteringMag', -0.003)).toBe('0.00 mag')
  expect(graphValue('magnitude', -0.001)).toBe('≈0.0 mag')
  expect(graphValue('magnitude', -1.26)).toBe('≈−1.3 mag')
})

it.each(cometCatalog)(
  '$name graph covers every observation and the full apparent magnitude range',
  (a) => {
    const records = observations.filter((o) => o.id === a.id)
    const times = graphDates(
      a.startUtcMs,
      a.untilUtcMs - 1,
      records.map((o) => o.utcMs),
    )
    const model = times.map((t) => activityAt(a.id, t)!.magnitude)
    const scale = graphScale('magnitude', model.concat(records.map((o) => o.magnitude)))
    for (const o of records) expect(times).toContain(o.utcMs)
    for (const m of [...model, ...records.map((o) => o.magnitude)]) {
      expect(scale.y(m)).toBeGreaterThanOrEqual(0)
      expect(scale.y(m)).toBeLessThanOrEqual(1)
    }
  },
)

it('keeps relative percentages comparable across objects and handles a flat series', () => {
  expect(graphScale('dustActivity', [0.44, 0.45]).y(0.5)).toBe(0.5)
  expect(graphValue('gasActivity', 0.5)).toBe('50.0%')
  expect(graphScale('scatteringMag', [0, 0]).axis.every((t) => Number.isFinite(t.fraction))).toBe(
    true,
  )
})
