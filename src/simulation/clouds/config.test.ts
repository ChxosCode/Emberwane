import { expect, it, vi } from 'vitest'
import { cloudFrame, cloudTransmission } from './field'
import { editRegion, movement, placeRegion } from './weather'
import {
  applyCloudPreset,
  cloudField,
  cloudPreset,
  cloudPresets,
  defaultClouds,
  resolveClouds,
  type CloudPreset,
} from './config'

const epoch = Date.UTC(2024, 11, 14, 8, 6)
const aim = { x: 0, y: 0.8, z: -0.6 }
const enabled = { ...defaultClouds(), enabled: true }

it('starts clear and preserves the five bounded D.2.5 controls on each preset', () => {
  expect(resolveClouds(undefined, epoch, 0)).toBeNull()
  expect(resolveClouds(defaultClouds(), epoch, 0)).toBeNull()
  expect(cloudPreset(enabled)).toBe('scattered')
  for (const key of Object.keys(cloudPresets) as CloudPreset[]) {
    const c = applyCloudPreset(enabled, key, 0)
    expect(cloudPreset(c)).toBe(key)
    expect(applyCloudPreset(c, key, 625.125)).toBe(c)
    const f = cloudField(c, epoch, 180)
    expect(f.artistic).toBe('evolved')
    expect(f.radius).toBe(6371.18)
    expect(f.low.coverage).toBeLessThan(100)
    expect(f.high.depth).toBe(0)
    expect(resolveClouds(c, epoch, 180)).toEqual(key === 'clear' ? null : f)
  }
})

it('matches D.2.5 at the moonlit key, including the scientific transmission', async () => {
  vi.stubGlobal('location', { search: '?phase=d2' })
  try {
    const { scenes, initialSettings, site } = await import('../../../tools/visual/clouds/scenes')
    const { interactionField } = await import('../../../tools/visual/clouds/interaction')
    const scene = scenes.find((s) => s.id === 'CL44')!
    const study = interactionField(initialSettings(scene))!
    const config = {
      ...enabled,
      seed: 775,
      coverage: 44,
      scale: 2.8,
      development: 44,
      speed: 28,
      heading: 30,
    }
    const actual = resolveClouds(config, epoch, site(scene).elevationM)!
    expect(actual).toEqual(study)
    const ray = { x: -0.8, y: 0.6, z: 0 }
    for (const ms of [0, scene.peakMs, 10800000, 1000.125]) {
      const pass = (w: typeof actual) => cloudTransmission(cloudFrame(w, epoch + ms), ray)
      expect(pass(actual)).toBe(pass(study))
    }
  } finally {
    vi.unstubAllGlobals()
  }
})

it('carries a drifted cloud and pinned gap across height, wind, seed and observation epoch changes', () => {
  const original = cloudField(enabled, epoch, 180)
  const placed = placeRegion(original, 'low', 'cloud', aim, epoch + 4500)
  const pinned = editRegion(
    placeRegion(placed, 'low', 'clearing', aim, epoch + 4650),
    2,
    { drift: false },
    epoch + 5500,
  )
  const authored = { ...enabled, regions: pinned.regions, nextId: pinned.nextId }
  const elapsed = 12345.625
  const next = applyCloudPreset(authored, 'heavy', elapsed, 180)
  expect(next.phase).toEqual(movement(original.low, elapsed / 1000))
  expect(next.regions.map((r) => [r.id, r.shapeSeed, r.drift])).toEqual(
    pinned.regions.map((r) => [r.id, r.shapeSeed, r.drift]),
  )
  expect(next.regions[0]!.ray).not.toEqual(aim)
  const field = resolveClouds(next, epoch, 180)!
  expect(
    cloudFrame(field, epoch + elapsed).low.regions.every((r) => r.shift.x === 0 && r.shift.z === 0),
  ).toBe(true)
  const moved = resolveClouds(next, epoch + 86400000, 180)!
  expect(cloudFrame(moved, epoch + 86400000 + elapsed).low).toEqual(
    cloudFrame(field, epoch + elapsed).low,
  )
  const manual = applyCloudPreset({ ...next, seed: 99 }, 'clear', elapsed, 180)
  const local = resolveClouds(manual, epoch, 180)!
  expect(local.low.coverage).toBe(0)
  expect(local.regions).toEqual(next.regions)
  expect(resolveClouds({ ...manual, enabled: false }, epoch, 180)).toBeNull()
})
