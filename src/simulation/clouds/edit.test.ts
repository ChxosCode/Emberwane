import { expect, it } from 'vitest'
import { horizontalToEnu } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { environment, defaultConditions } from '../visibility/environment'
import { cloudField, defaultClouds, type CloudConfig } from './config'
import { cloudDirection } from './direct'
import { editClouds, locateRegion, readCloudConditions } from './edit'
import { cloudFrame, cloudTransmission } from './field'
import { movement, regionLimit } from './weather'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2024, 11, 14, 8, 6)
const manual = { ...defaultClouds('clear'), enabled: true }
const direction = { azimuthDeg: 357, altitudeDeg: 52 }
const ray = cloudDirection(horizontalToEnu(direction))
const bank = editClouds(manual, { kind: 'place', type: 'cloud', direction }, 0)
const field = (c: CloudConfig) => cloudField(c, epoch, site.elevationM)
const through = (c: CloudConfig, ms: number) =>
  cloudTransmission(cloudFrame(field(c), epoch + ms), ray, Infinity, 128)

it('uses bounded controls, re-anchors movement and preserves a drifted center when growth changes', () => {
  const t = 67000.125
  const before = locateRegion(bank, 1, t, site.elevationM)!
  const next = editClouds(
    bank,
    {
      kind: 'controls',
      patch: { heading: 0, speed: 50, scale: 6, development: 100, coverage: 105 },
    },
    t,
    site.elevationM,
  )
  expect(next).toMatchObject({ coverage: 70, scale: 4.5, speed: 30, heading: 0, development: 100 })
  expect(next.phase).toEqual(movement(field(bank).low, t / 1000))
  const after = locateRegion(next, 1, t, site.elevationM)!
  expect(after.azimuthDeg).toBeCloseTo(before.azimuthDeg, 10)
  expect(after.altitudeDeg).toBeCloseTo(before.altitudeDeg, 10)
  const altered = editClouds(next, { kind: 'controls', patch: { coverage: 20 } }, t + 1)
  expect(altered.phase).toBe(next.phase)
  expect(editClouds(next, { kind: 'controls', patch: { heading: 0 } }, t + 1)).toBe(next)
  expect(() => editClouds(next, { kind: 'controls', patch: { heading: NaN } }, t)).toThrow()
})

it('preserves time, shape and identity across seeds, pinning, resizing, moving and unpinning', () => {
  expect(bank.regions[0]).toMatchObject({ drift: true, radius: 0.8, id: 1 })
  const t = 18000
  const at = locateRegion(bank, 1, t)!
  expect(locateRegion(bank, 1, 0)!.azimuthDeg).toBeCloseTo(direction.azimuthDeg)
  expect(at.azimuthDeg).not.toBeCloseTo(direction.azimuthDeg)
  const pinned = editClouds(bank, { kind: 'region', id: 1, patch: { drift: false } }, t)
  expect(locateRegion(pinned, 1, t + 190000)).toEqual(at)
  const seeded = editClouds(pinned, { kind: 'seed', seed: 98488 }, t)
  expect(seeded.regions).toBe(pinned.regions)
  expect(through(seeded, t)).toBe(through(pinned, t))
  expect(() => editClouds(seeded, { kind: 'seed', seed: 1000000 }, t)).toThrow()
  const moved = editClouds(
    seeded,
    { kind: 'place', id: 1, type: 'cloud', direction, radius: 1.25, strength: 0.5 },
    t,
  )
  expect(moved.regions[0]).toMatchObject({
    shapeSeed: bank.regions[0]!.shapeSeed,
    drift: false,
    strength: 0.5,
    radius: 1.25,
  })
  expect(moved.nextId).toBe(2)
  const narrow = editClouds(
    moved,
    { kind: 'region', id: 1, patch: { radius: 0.04, drift: true } },
    t,
  )
  expect(locateRegion(narrow, 1, t)!.radiusDeg).toBeLessThan(locateRegion(moved, 1, t)!.radiusDeg)
  expect(locateRegion(narrow, 1, t)!.altitudeDeg).toBeCloseTo(direction.altitudeDeg)
  expect(locateRegion(narrow, 1, t + 24 * 3600000)).toBeNull()
  expect(locateRegion(narrow, 1, t)).toEqual(locateRegion(JSON.parse(JSON.stringify(narrow)), 1, t))
})

it('pins new gaps, distinguishes full from partial clearings, and preserves local shapes across manual-only edits', () => {
  const opened = editClouds(bank, { kind: 'place', type: 'clearing', direction }, 0)
  expect(opened.regions[1]).toMatchObject({ drift: false, radius: 0.8 })
  expect(locateRegion(opened, 1, 0)!.cleared).toBe(true)
  expect(locateRegion(opened, 2, -5000)).toEqual(locateRegion(opened, 2, 5000))
  expect(through(bank, 0)).toBeLessThan(0.95)
  expect(through(opened, 0)).toBe(1)
  const thinned = editClouds(opened, { kind: 'region', id: 2, patch: { strength: 0.5 } }, 0)
  expect(locateRegion(thinned, 1, 0)!.cleared).toBe(false)
  expect(through(thinned, 0)).toBeGreaterThan(through(bank, 0))
  expect(through(thinned, 0)).toBeLessThan(1)
  expect(through(editClouds(opened, { kind: 'remove', id: 2 }, 0), 0)).toBe(through(bank, 0))
  const drifting = editClouds(opened, { kind: 'region', id: 2, patch: { drift: true } }, 0)
  expect(locateRegion(drifting, 1, 3000)!.cleared).toBe(true)
  expect(locateRegion(opened, 1, 90000)!.cleared).toBe(false)
})

it('rejects below-horizon aims and permits moves without allocating another slot', () => {
  const add = { kind: 'place', type: 'cloud', direction } as const
  expect(editClouds(manual, { ...add, direction: { ...direction, altitudeDeg: -1 } }, 0)).toBe(
    manual,
  )
  expect(editClouds(manual, { ...add, id: 17 }, 0)).toBe(manual)
  let full: CloudConfig = manual
  for (let i = 0; i < regionLimit; i++) full = editClouds(full, add, i)
  expect(full.regions).toHaveLength(8)
  expect(editClouds(full, add, 0)).toBe(full)
  const moved = editClouds(
    full,
    { ...add, id: 2, direction: { azimuthDeg: 0, altitudeDeg: 90 } },
    -20,
  )
  expect(locateRegion(moved, 2, -20)?.altitudeDeg).toBeCloseTo(90)
  expect(moved.nextId).toBe(full.nextId)
  const empty = editClouds(moved, { kind: 'clear' }, 5000)
  expect(empty.regions).toHaveLength(0)
  expect(empty.nextId).toBe(full.nextId)
  expect(editClouds(empty, add, 0).regions[0]?.id).toBe(full.nextId)
})

it('reads the current sky on demand with terrain and time, without camera-dependent weather estimates', () => {
  const sky = observeAt({ site, epochUtcMs: epoch }, 0)
  const env = environment(sky, { ...defaultConditions, weather: field(bank) })
  const a = readCloudConditions(env, epoch, direction)
  expect(a.center).toBeLessThan(0.95)
  expect(a.open).toBeGreaterThan(0.9)
  expect(a.sun).toBeNull()
  expect(a.moon).toBe(env.clouds!.moon)
  const elsewhere = readCloudConditions(env, epoch, { azimuthDeg: 180, altitudeDeg: 30 })
  expect(elsewhere.center).toBe(1)
  expect(elsewhere.open).toBe(a.open)
  const later = readCloudConditions(env, epoch + 350000, direction)
  expect(later.center).toBe(1)
  expect(readCloudConditions(env, epoch, direction, () => true)).toEqual({
    sun: null,
    moon: null,
    open: null,
    center: null,
    limited: false,
  })
  const daytime = environment(observeAt({ site, epochUtcMs: Date.UTC(2026, 11, 14, 17) }, 0))
  expect(readCloudConditions(daytime, daytime.sky.utcMs, direction)).toMatchObject({
    open: 1,
    center: 1,
    sun: 1,
  })
  const huge = editClouds(
    manual,
    { kind: 'place', type: 'cloud', radius: 12, direction: { azimuthDeg: 0, altitudeDeg: 90 } },
    0,
  )
  const over = environment(sky, { ...defaultConditions, weather: field(huge) })
  const masked = readCloudConditions(over, epoch, direction, (d) => d.altitudeDeg < 78)
  expect(masked.open).toBe(0)
  expect(masked.limited).toBe(true)
})
