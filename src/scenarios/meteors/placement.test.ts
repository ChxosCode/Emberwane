import { expect, it, vi } from 'vitest'
import { ecefDirectionToEnu, ecefToGeodetic, enuDirectionToEcef } from '../../astronomy/earth'
import { horizontalToEnu } from '../../astronomy/frames'
import { magnitude } from '../../astronomy/vector'
import { entryPath, scale } from '../../simulation/physics/path'
import { solveTrace } from '../../simulation/solutions'
import { referenceMeteor, valid } from './fixture'
import { createMeteor, duplicateMeteor, resolveMeteor, resolveMeteorSet } from './index'
import { destination, relocateEntry } from './placement'

it.each(['GEM', 'PER'] as const)(
  'rebuilds the %s ray at the poles, across the date line and over the observer',
  (name) => {
    const { values, entry, epoch, site } = referenceMeteor(name)
    const original = valid(createMeteor(values, epoch))
    const heading = (e: typeof entry) => {
      const v = ecefDirectionToEnu(e.velocityEcefKmS, e)
      return Math.atan2(v.x, v.y)
    }
    for (const [latitudeDeg, longitudeDeg] of [
      [90, 45],
      [-90, -125],
      [0, -180],
      [65, 180],
      [site.latitudeDeg, site.longitudeDeg],
    ] as const) {
      const placement = { latitudeDeg, longitudeDeg }
      const moved = valid(createMeteor({ ...values, placement }, epoch))
      expect(moved.original).toEqual(original.original)
      expect(moved.definition.version).toBe(2)
      expect(Object.isFrozen(moved.definition.placement)).toBe(true)
      expect(moved.entry.draws).toEqual(original.entry.draws)
      const point = ecefToGeodetic(moved.entry.positionEcefKm)
      expect(point.latitudeDeg).toBeCloseTo(latitudeDeg, 10)
      if (Math.abs(latitudeDeg) < 90) expect(point.longitudeDeg).toBeCloseTo(longitudeDeg, 10)
      expect(heading(moved.entry)).toBeCloseTo(heading(entry), 5)
      expect(magnitude(moved.entry.velocityEcefKmS)).toBeCloseTo(values.experiment.speedKmS, 10)
      expect(entryPath(moved.entry).endDistanceM).toBeGreaterThan(0)
      const restored = valid(resolveMeteor(JSON.parse(JSON.stringify(moved.definition)), epoch))
      expect(restored).toEqual(moved)
      const copy = valid(duplicateMeteor(restored.definition, 'authored:copy', epoch))
      expect(copy.entry.draws?.observer).toBe('authored:copy')
      const trace = (e: typeof moved) =>
        solveTrace(e.incident, 'experiment', values.experiment, {
          profile: values.profile,
          breakup: values.breakup!,
        })
      expect(trace(copy).knots).toEqual(trace(moved).knots)
      expect(copy.definition.role).toBe('addition')
    }
  },
)

it('preserves a shallow inward crossing instead of forcing an atmospheric impact', () => {
  const { entry } = referenceMeteor()
  const velocity = enuDirectionToEcef(
    horizontalToEnu({ azimuthDeg: 270, altitudeDeg: -0.02 }),
    entry,
  )
  const grazer = { ...entry, velocityEcefKmS: scale(velocity, entry.relativeKmS) }
  const moved = relocateEntry(grazer, { latitudeDeg: -58, longitudeDeg: 120 })
  const path = entryPath(moved)
  expect(path.endDistanceM).toBeGreaterThan(0)
  expect(path.endReason).toBe('exit')
  expect(path.altitudeAt(path.endDistanceM / 2)).toBeLessThan(path.altitudeAt(0))
})

it('uses one fixed compass destination, including departures at the pole and longitude wrap', () => {
  const here = { latitudeDeg: 0, longitudeDeg: 179.9 }
  expect(destination(here, 90, 0)).toEqual(here)
  const east = destination(here, 90, (6371 * Math.PI) / 180)
  expect(east.longitudeDeg).toBeCloseTo(-179.1, 10)
  expect(east.latitudeDeg).toBeCloseTo(0, 10)
  const pole = destination({ latitudeDeg: 90, longitudeDeg: 30 }, 180, (6371 * Math.PI) / 180)
  expect(pole.latitudeDeg).toBeCloseTo(89, 10)
  expect(pole.longitudeDeg).toBeCloseTo(30, 10)
})

it('accepts legacy and relocated definitions together and rejects unsupported geometry atomically', () => {
  const { values, epoch } = referenceMeteor()
  const first = valid(createMeteor(values, epoch)).definition
  expect(first.version).toBe(1)
  expect(first).not.toHaveProperty('placement')
  const next = { ...first, version: 2, id: 'authored:b', role: 'addition' }
  const good = { latitudeDeg: 40, longitudeDeg: -160 }
  expect(resolveMeteorSet([first, { ...next, placement: good }], epoch).ok).toBe(true)
  const getter = vi.fn()
  for (const placement of [
    null,
    undefined,
    { ...good, elevationM: 1 },
    { ...good, latitudeDeg: NaN },
    { ...good, latitudeDeg: 91 },
    { ...good, longitudeDeg: 181 },
    Object.defineProperty({ ...good }, 'latitudeDeg', { get: getter }),
  ]) {
    expect(resolveMeteorSet([first, { ...next, placement }], epoch).ok).toBe(false)
  }
  expect(resolveMeteor(next, epoch).ok).toBe(false)
  expect(resolveMeteor({ ...first, placement: good }, epoch).ok).toBe(false)
  expect(getter).not.toHaveBeenCalled()
})
