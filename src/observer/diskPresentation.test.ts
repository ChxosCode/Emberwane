import { expect, it } from 'vitest'
import { DEG } from '../astronomy/frames'
import { observeAt } from '../astronomy/observation'
import { displayPlanets, planetsAt } from '../astronomy/planets'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { createDiskPresenter, noDisks, type DiskFrame } from './diskPresentation'
import { enhancedGain, eyeDistancePx, solarDiameterDeg } from './diskScale'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const at = (utc: string) => observeAt({ site, epochUtcMs: Date.parse(utc) }, 0)
const sky = at('2026-02-02T01:00:00Z')
const env = environment(sky, defaultConditions)
const frame: DiskFrame = { env, terrain: null, planets: true, fov: 72, height: 844 }
const phone = eyeDistancePx(390, 844)
const star = {
  id: 'star:test',
  position: { azimuthDeg: env.moon.azimuthDeg, altitudeDeg: env.moon.altitudeDeg + 0.74 },
}

it('blends viewing distances without steps at screen class boundaries or changes in orientation', () => {
  expect(phone).toBeCloseTo(eyeDistancePx(844, 390), 12)
  for (const [w, h] of [
    [560, 844],
    [1200, 900],
    [1728, 1080],
    [680, 1080],
    [1920, 1080],
  ] as const) {
    const widthAt = (width: number) => enhancedGain(72, h, eyeDistancePx(width, h))
    expect(Math.abs(widthAt(w - 1) - widthAt(w + 1))).toBeLessThan(0.08)
  }
  expect(enhancedGain(72, 844, phone)).toBeCloseTo(4.13, 2)
  expect(enhancedGain(72, 390, phone)).toBe(6)
  expect(enhancedGain(72, 0, phone)).toBe(1)
  expect(enhancedGain(72, 844, 0)).toBe(1)
})

it('retains presence beyond 72° without reversing zoom, hitting a hard step or growing past 6×', () => {
  const disk = (fov: number, h: number) =>
    (h * Math.tan((0.5387 * DEG) / 2) * enhancedGain(fov, h, phone)) / Math.tan((fov * DEG) / 2)
  expect(disk(94, 844)).toBeGreaterThan(20)
  expect(disk(94, 844)).toBeLessThan(disk(72, 844))
  for (const h of [225, 390, 550, 683, 844, 1080, 1536, 3600]) {
    let last = Infinity
    let gain = 1
    for (let i = 20; i <= 1080; i++) {
      const fov = i / 10
      const current = disk(fov, h)
      const ratio = enhancedGain(fov, h, phone)
      if (ratio < gain || ratio > 6 || current >= last)
        throw Error('Unexpected zoom at ' + h + 'px, ' + fov + '°')
      last = current
      gain = ratio
    }
  }
})

it('uses display radians only, preserves physical readings, and leaves zoomed views unchanged', () => {
  const presenter = createDiskPresenter()
  const real = presenter.sample(frame, 0)
  const sample = env.sample(env.moon)
  expect(real.sunRadius).toBeCloseTo((solarDiameterDeg(sky) * DEG) / 2, 11)
  expect(real.moonRadius).toBeCloseTo((env.moon.diameterDeg * DEG) / 2, 11)
  const large = presenter.sample(frame, phone)
  expect(large.moonRadius).toBeCloseTo(large.moonFactor * real.moonRadius, 11)
  expect(large.moonFactor).toBeGreaterThan(4)
  expect(large.sunFactor).toBe(1)
  expect(large.glare).toBe(0)
  expect(presenter.sample({ ...frame, fov: 10 }, phone)).toEqual(real)
  expect(presenter.sample({ ...frame, fov: 2 }, phone)).toEqual(real)
  expect(presenter.sample(frame, 0)).toEqual(real)
  expect(env.sample(env.moon)).toEqual(sample)
})

it('never draws a disabled body or adjusts glare with sunlight off', () => {
  const day = at('2026-02-01T18:00:00Z')
  const presenter = createDiskPresenter()
  const sample = (sunlight: boolean, moonlight: boolean) =>
    presenter.sample(
      { ...frame, env: environment(day, { ...defaultConditions, sunlight, moonlight }) },
      phone,
    )
  expect(sample(true, true).glare).toBeGreaterThan(0)
  expect(sample(true, false).moonRadius).toBe(0)
  expect(sample(false, true)).toMatchObject({ sunFactor: 1, sunRadius: 0, glare: 0 })
  expect(sample(false, false)).toEqual(noDisks)
})

it('eases the extra limb away from a selected object and handles a rapid reversal without a jump', () => {
  const presenter = createDiskPresenter()
  const read = (point: typeof star | null, ms: number) =>
    presenter.sample(frame, phone, point, ms, false).moonRadius / DEG
  const full = read(null, 0)
  expect(full).toBeGreaterThan(0.74)
  expect(read(star, 100)).toBe(full)
  expect(presenter.moving).toBe(true)
  const middle = read(star, 210)
  expect(middle).toBeLessThan(full)
  expect(read(null, 210)).toBe(middle)
  const reversing = read(null, 255)
  expect(reversing).toBeGreaterThan(middle)
  expect(read(star, 260)).toBe(reversing)
  const protectedRadius = read(star, 480)
  expect(protectedRadius).toBeLessThan(0.74)
  expect(protectedRadius).toBeGreaterThanOrEqual(env.moon.diameterDeg / 2)
  expect(presenter.moving).toBe(false)
  expect(read(null, 500)).toBeCloseTo(protectedRadius, 12)
  expect(read(null, 720)).toBe(full)
  expect(presenter.moving).toBe(false)
  expect(presenter.sample(frame, phone, star, 721, true).moonRadius / DEG).toBeCloseTo(
    protectedRadius,
    12,
  )
  expect(presenter.moving).toBe(false)
})

it('reuses a renderer endpoint across camera changes without sharing planets between sites', () => {
  const copy = observeAt({ site, epochUtcMs: sky.utcMs }, 0)
  const first = displayPlanets(sky)
  const next = displayPlanets(observeAt({ site, epochUtcMs: sky.utcMs }, 1))
  expect(displayPlanets(copy)).toBe(first)
  expect(next).not.toBe(first)
  const elsewhere = observeAt({ site: { ...site, longitudeDeg: 0 }, epochUtcMs: sky.utcMs }, 0)
  expect(displayPlanets(elsewhere)).toEqual(planetsAt(elsewhere))
  expect(displayPlanets(elsewhere)).not.toEqual(first)
})
