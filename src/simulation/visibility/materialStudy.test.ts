import { expect, it } from 'vitest'
import { materialOptions } from '../materials/benchOptions'
import { resolveMaterial } from '../materials'
import { defaultConditions } from './environment'
import { observeMaterial, pairCrossings } from './materialStudy'

const startMs = Date.UTC(2026, 11, 14, 8, 1, 26)
const scenario = {
  site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
  model: 'thermal' as const,
  seed: 837294,
  startMs,
  endMs: startMs + 250,
}
it('keeps benchmark search and solving on the same validated material draw', () => {
  expect(materialOptions(['--profile=mixture', '--realization=9'])).toMatchObject({
    profile: 'mixture',
    realization: 9,
  })
  expect(materialOptions([])).toMatchObject({ profile: 'reference', realization: 0 })
  expect(() => materialOptions(['--profile=x'])).toThrow()
  expect(() => materialOptions(['--realization=-1'])).toThrow()
})
it('pairs by crossing ID and keeps the material realization separate from perception', () => {
  const reference = observeMaterial(scenario, 'reference')
  const varied = observeMaterial(scenario, 'mixture', 2)
  const points = pairCrossings(reference.crossings, varied.crossings)
  expect(points.length).toBeGreaterThan(0)
  expect(points.some((p) => Math.abs(p.delayMs) > 0)).toBe(true)
  const blank = observeMaterial(
    { ...scenario, conditions: { ...defaultConditions, limit: -20 } },
    'mixture',
    2,
  )
  expect(blank.expected).toBe(0)
  for (const [id, body] of varied.crossings) {
    expect(body.density).toBe(resolveMaterial({ id }, 'mixture', 2).thermal.bulkDensityKgM3)
    expect(blank.crossings.get(id)?.peakMs).toBe(body.peakMs)
  }
  expect(() => pairCrossings(reference.crossings, new Map())).toThrow('Unequal')
  expect(() =>
    pairCrossings(
      new Map([['bad', reference.crossings.values().next().value!]]),
      new Map([['other', reference.crossings.values().next().value!]]),
    ),
  ).toThrow('Unmatched')
}, 15000)
