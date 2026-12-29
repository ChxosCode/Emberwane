import { beforeAll, expect, it } from 'vitest'
import { cometsAt } from '../../../src/astronomy/comets'
import { observeAt } from '../../../src/astronomy/observation'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { magnitude, subtract } from '../../../src/astronomy/vector'
import { qualifyScience } from './fScience'
import { extraObservers } from './fixtures/extraObservers'
import { references } from './reference'

let report: ReturnType<typeof qualifyScience>
beforeAll(() => {
  report = qualifyScience()
})

it('reports every raw location miss separately from the diagnostic pole rotation', () => {
  const { limits, positions, review, status } = report
  expect(limits.headArcsec).toBe(60)
  for (const group of [positions.original, positions.withheld, positions.extra])
    expect(group.missed).toBe(0)
  const polar = positions.polar
  expect(polar.count).toBe(15)
  expect(polar.missed).toBe(polar.values.filter((p) => p.headArcsec >= 60).length)
  expect(status).toBe(polar.missed ? 'review' : 'pass')
  expect(review.length).toBe(polar.missed ? 1 : 0)
  for (const sample of polar.values) {
    expect(sample.equatorialArcsec).toBeLessThan(1)
    expect(sample.altitudeArcsec).toBeLessThan(1)
    expect('diagnosticArcsec' in sample && sample.diagnosticArcsec).toBeLessThan(60)
  }
  for (const latitude of [-89.98, -89, -85, 0, 85, 89]) {
    const rows = extraObservers.filter(({ site }) => site.latitudeDeg === latitude)
    expect(new Set(rows.map((r) => r.utcMs)).size).toBe(15)
    expect(new Set(rows.map((r) => r.id)).size).toBe(3)
  }
})

it('keeps supplemental observations independent of the original gates, with signed residuals', () => {
  const { comets } = report
  expect(comets.map((c) => c.brightness.fixed.count).sort()).toEqual([17, 20, 21])
  for (const {
    brightness: { supplemental },
  } of comets) {
    expect(supplemental.samples).toHaveLength(3)
    for (const { reported, estimated, residual } of supplemental.samples)
      expect(residual).toBe(estimated - reported)
  }
  const estimates = comets.find((c) => c.id === 'mcnaught')!.brightness.supplemental.samples
  expect(estimates[0]?.utc).toBe(new Date(Date.UTC(2007, 0, 29) + 0.96 * MS_PER_DAY).toISOString())
  expect(estimates[0]?.residual).toBeCloseTo(-0.934, 3)
  expect(estimates[2]?.residual).toBeCloseTo(0.36, 3)
})

it('checks each dust cadence, midnight joins and physical horizon and north crossings', () => {
  const { comets } = report
  expect(new Set(comets.flatMap((c) => c.continuity.strides))).toEqual(new Set([1, 3, 6, 12]))
  for (const { continuity } of comets) {
    expect(continuity.boundaries).toBeGreaterThan(0)
    expect(continuity.cadenceChanges).toBeGreaterThan(0)
    for (const edge of Object.values(continuity.crossings))
      expect(edge.stepArcsec).toBeLessThan(0.05)
  }
})

it.each([references.H1, references.N4, references.M2])(
  'applies the 4.5 km height change once at $site.name',
  ({ site, utc }) => {
    const read = (elevationM: number) =>
      cometsAt(observeAt({ site: { ...site, elevationM }, epochUtcMs: Date.parse(utc) }, 0))[0]!
    const low = read(0),
      high = read(4500)
    const ray = ({ axisEnu: p, distanceKm: r }: typeof low) => ({
      x: p.x * r,
      y: p.y * r,
      z: p.z * r,
    })
    const displacement = subtract(ray(low), ray(high))
    expect(magnitude(subtract(displacement, { x: 0, y: 0, z: 4.5 }))).toBeLessThan(0.000001)
    expect(high.heliocentricKm).toBe(low.heliocentricKm)
  },
)
