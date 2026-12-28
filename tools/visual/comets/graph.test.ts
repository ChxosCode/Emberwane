import { expect, it } from 'vitest'
import { graphDates, graphOffset, graphScale, graphValue } from './graph'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { cometCatalog } from '../../../src/astronomy/comets/catalog'
import { activityAt } from '../../../src/astronomy/comets/activity'
import { observations } from '../../../src/astronomy/comets/photometry'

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
