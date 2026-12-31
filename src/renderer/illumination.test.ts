import { DataUtils, HalfFloatType, LinearFilter, RepeatWrapping } from 'three'
import { describe, expect, it } from 'vitest'
import { DEG, horizontalToEnu } from '../astronomy/frames'
import { observeAt } from '../astronomy/observation'
import { shadowFor } from '../astronomy/lunarEclipse'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { createIllumination } from './illumination'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const sky = observeAt({ epochUtcMs: Date.UTC(2024, 11, 14, 8), site }, 0)
const optics = environment(sky, defaultConditions)

describe('Sky Map illumination uniforms', () => {
  it('updates the shadow independently of phase, ambient daylight and the original sky revision', () => {
    const instant = observeAt({ site, epochUtcMs: Date.UTC(2025, 2, 14, 6, 59) }, 0)
    const conditions = { ...defaultConditions, lunarEclipses: 1 as const }
    const full = environment(instant, conditions)
    const legacy = environment(instant, defaultConditions)
    const lighting = createIllumination()
    const u = lighting.uniforms
    const clear = () => {
      expect(u.eclipseRadii.value.toArray()).toEqual([0, 0])
      expect(u.eclipseAxis.value.toArray()).toEqual([0, 0, 0])
      expect(u.eclipseOffset.value.toArray()).toEqual([0, 0, 0])
      expect(u.eclipseLight.value).toBe(1)
    }
    try {
      const eclipse = full.eclipse!
      const { axis, offset } = shadowFor(instant, eclipse)
      for (const target of [full, environment(instant, { ...conditions, sunlight: false })]) {
        lighting.setEnvironment(target)
        expect(u.eclipseLight.value).toBe(eclipse.light)
        expect(u.eclipseLight.value).toBeLessThan(0.001)
        expect(u.eclipseRadii.value.toArray()).toEqual([eclipse.umbraKm, eclipse.penumbraKm])
        expect(u.eclipseAxis.value.toArray()).toEqual([axis.x, axis.y, axis.z])
        expect(u.eclipseOffset.value.toArray()).toEqual([offset.x, offset.y, offset.z])
        expect(u.moonPhase.value).toBe(legacy.moon.fraction)
        expect(u.moonPhase.value).toBeGreaterThan(0.999)
        expect((2 * u.moonRadius.value) / DEG).toBeCloseTo(legacy.moon.diameterDeg, 9)
        lighting.setEnvironment(legacy)
        clear()
      }
      lighting.setEnvironment(full)
      lighting.setEnvironment(environment(instant, { ...conditions, moonlight: false }))
      clear()
      expect(u.moonRadius.value).toBe(0)
      lighting.setEnvironment(full)
      lighting.setEnvironment(environment(sky, conditions))
      clear()
      lighting.setEnvironment(full)
      lighting.setEnvironment(null)
      clear()
    } finally {
      lighting.dispose()
    }
  })

  it('uses a topocentric disk radius, orientation and visible phase', () => {
    const lighting = createIllumination()
    lighting.setEnvironment(optics)
    const { moon, moonRadius, lunarSun, moonPhase, sunRadius } = lighting.uniforms
    const enu = horizontalToEnu(optics.moon)
    expect(moon.value.toArray()).toEqual([enu.x, enu.z, -enu.y])
    expect((moonRadius.value * 2) / DEG).toBeCloseTo(optics.moon.diameterDeg, 8)
    expect((1 - moon.value.dot(lunarSun.value)) / 2).toBeCloseTo(moonPhase.value, 8)
    expect((sunRadius.value * 2) / DEG).toBeCloseTo(0.54, 2)
    lighting.setEnvironment(
      environment(sky, { ...defaultConditions, sunlight: false, moonlight: false }),
    )
    expect(moonRadius.value).toBe(0)
    expect(sunRadius.value).toBe(0)
    lighting.dispose()
  })

  it('uploads directional light with independent contributions at the horizon and zenith', () => {
    const lighting = createIllumination()
    lighting.setEnvironment(optics)
    const { skyLight } = lighting.uniforms
    const { width, height, data } = skyLight.value.image
    for (const index of [0, width - 1, 17 * width + 8, width * height - 1]) {
      const angle = {
        altitudeDeg: (90 * Math.floor(index / width)) / (height - 1),
        azimuthDeg: (360 * (index % width)) / width,
      }
      const expected = optics.sample(angle)
      const channels = [
        expected.skyMag,
        expected.moonFraction,
        expected.sunFraction,
        expected.artificialFraction,
      ]
      channels.forEach((value, channel) => {
        const actual = DataUtils.fromHalfFloat((data as Uint16Array)[index * 4 + channel]!)
        expect(Math.abs(value - actual)).toBeLessThan(0.016)
      })
    }
    lighting.dispose()
  })

  it('reuses the tables when panning and updates transmission when air changes', () => {
    const lighting = createIllumination()
    lighting.setEnvironment(optics)
    const skyTexture = lighting.uniforms.skyLight.value
    const airTexture = lighting.uniforms.airLoss.value
    const versions = [skyTexture.version, airTexture.version]
    lighting.setEnvironment(optics)
    expect([skyTexture.version, airTexture.version]).toEqual(versions)
    const original = Array.from(airTexture.image.data as Uint16Array)
    lighting.setEnvironment(environment(sky, { ...defaultConditions, extinction: 0.8 }))
    expect(airTexture.version).toBe(versions[1]! + 1)
    const data = airTexture.image.data as Uint16Array
    for (const alt of [0, 0.5, 1, 2.25, 5, 15.4, 30, 48.7, 90]) {
      const t = (data.length - 1) * Math.sqrt(alt / 90)
      const a = DataUtils.fromHalfFloat(data[Math.floor(t)]!)
      const b = DataUtils.fromHalfFloat(data[Math.ceil(t)]!)
      const loss = a + (b - a) * (t - Math.floor(t))
      expect(Math.abs(loss - extinctionMag(alt, 0.8))).toBeLessThan(0.025)
    }
    lighting.setEnvironment(optics)
    expect(Array.from(data)).toEqual(original)
    lighting.dispose()
  })

  it('reuses dark tables across UTC ticks and rebuilds them for changing light and conditions', () => {
    const lighting = createIllumination()
    const { skyLight, starLimit, moon, moonRadius, sun } = lighting.uniforms
    const observation = { epochUtcMs: Date.UTC(2026, 11, 14, 8), site }
    const dark = observeAt(observation, 0)
    const later = observeAt(observation, 60)
    function check(next: ReturnType<typeof environment>, rebuild: boolean) {
      const skyVersion = skyLight.value.version
      const limitVersion = starLimit.value.version
      lighting.setEnvironment(next)
      expect(skyLight.value.version).toBe(skyVersion + Number(rebuild))
      expect(starLimit.value.version).toBe(limitVersion + Number(rebuild))

      // A fresh renderer always evaluates all 90 × 31 directions.
      const fresh = createIllumination()
      fresh.setEnvironment(next)
      for (const key of ['skyLight', 'starLimit'] as const) {
        const actual = lighting.uniforms[key].value.image.data as Uint16Array
        const expected = fresh.uniforms[key].value.image.data as Uint16Array
        expect(actual.every((word, i) => word === expected[i])).toBe(true)
      }
      fresh.dispose()
    }

    check(environment(dark), true)
    const priorMoon = moon.value.clone()
    const priorSun = sun.value.clone()
    check(environment(later), false)
    expect(moon.value.equals(priorMoon)).toBe(false)
    expect(sun.value.equals(priorSun)).toBe(false)
    check(environment(later, { ...defaultConditions, limit: 3, sensitivity: 1 }), false)
    check(environment(later, { ...defaultConditions, skyMag: 19 }), true)
    check(environment(later, { ...defaultConditions, skyMag: 19, extinction: 0.5 }), true)
    check(environment(dark), true)
    check(environment({ ...dark, sun: { azimuthDeg: 180, altitudeDeg: -18 } }), false)
    check(environment({ ...dark, sun: { azimuthDeg: 180, altitudeDeg: -12 } }), true)
    check(environment({ ...dark, sun: { azimuthDeg: 270, altitudeDeg: -12 } }), true)
    check(environment(dark), true)
    check(optics, true)
    check(environment(sky, { ...defaultConditions, moonlight: false }), true)
    expect(moonRadius.value).toBe(0)
    check(environment(dark), false)
    expect(moonRadius.value).toBeGreaterThan(0)
    lighting.setEnvironment(null)
    check(environment(dark), true)
    lighting.dispose()
  })
})

describe('Transient sky light', () => {
  it('keeps faint opposite-sky light and signed color through the half-float upload', () => {
    const lighting = createIllumination()
    const { flashLight, flashScale } = lighting.uniforms
    const rgba = Float32Array.of(
      -1e-9,
      1.2e-8,
      2e-8,
      1e-8,
      1e-12,
      1e-12,
      1e-12,
      1e-12,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    )
    const original = rgba.slice()
    const field = { width: 2, height: 2, gain: 1, rgba }
    expect(lighting.setFlash(field)).toBe(true)
    const texture = flashLight.value!
    expect(texture.type).toBe(HalfFloatType)
    expect(texture.wrapS).toBe(RepeatWrapping)
    expect(texture.minFilter).toBe(LinearFilter)
    expect(texture.magFilter).toBe(LinearFilter)
    for (const gain of [1, 10000, 1]) {
      lighting.setFlash({ ...field, gain })
      const data = texture.image.data as Uint16Array
      for (let i = 0; i < rgba.length; i++) {
        const actual = DataUtils.fromHalfFloat(data[i]!) * flashScale.value
        const expected = rgba[i]! * gain
        expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.abs(expected) * 0.001)
      }
    }
    expect(rgba).toEqual(original)
    lighting.dispose()
  })

  it('reuses the upload when panning, invalidates on a new UTC even if the buffer is reused, and clears on exit', () => {
    const lighting = createIllumination()
    lighting.setEnvironment(optics)
    const { skyLight, airLoss, flashLight, flashScale } = lighting.uniforms
    const versions = [skyLight.value.version, airLoss.value.version]
    const rgba = new Float32Array(4 * 4 * 3)
    const field = { width: 4, height: 3, gain: 1, rgba }
    expect(lighting.setFlash(null)).toBe(false)
    expect(lighting.setFlash(field)).toBe(false)
    expect(flashLight.value).toBeNull()
    rgba[3] = 1e-4
    const active = { ...field }
    expect(lighting.setFlash(active)).toBe(true)
    const texture = flashLight.value!
    const version = texture.version
    const scale = flashScale.value
    expect(lighting.setFlash(active)).toBe(true)
    expect(texture.version).toBe(version)
    rgba[3] = 2e-4
    expect(lighting.setFlash({ ...active })).toBe(true)
    expect(flashLight.value).toBe(texture)
    expect(texture.version).toBe(version + 1)
    expect(flashScale.value).toBe(2 * scale)
    expect(lighting.setFlash(null)).toBe(false)
    expect(flashScale.value).toBe(0)
    expect(lighting.setFlash(active)).toBe(true)
    rgba.fill(0)
    expect(lighting.setFlash({ ...active })).toBe(false)
    expect(flashScale.value).toBe(0)
    expect([skyLight.value.version, airLoss.value.version]).toEqual(versions)
    lighting.dispose()
  })

  it('releases the previous angular texture on resize and the remaining texture on disposal', () => {
    const lighting = createIllumination()
    const { flashLight } = lighting.uniforms
    let disposed = 0
    for (const height of [3, 5]) {
      lighting.setFlash({
        width: 4,
        height,
        rgba: new Float32Array(4 * 4 * height).fill(1),
        gain: 1,
      })
      const texture = flashLight.value!
      texture.addEventListener('dispose', () => disposed++)
      expect(texture.image.height).toBe(height)
    }
    expect(disposed).toBe(1)
    lighting.dispose()
    expect(disposed).toBe(2)
  })
})
