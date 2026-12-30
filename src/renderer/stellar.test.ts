import { describe, expect, it } from 'vitest'
import { BufferAttribute, DataUtils, Vector3 } from 'three'
import { observeAt } from '../astronomy/observation'
import { lunarAt } from '../astronomy/lunar'
import { horizontalToEnu, rotate } from '../astronomy/frames'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { parseCatalog } from './catalog'
import catalogText from '../assets/catalog-hyg41.csv?raw'
import { celestialMotion } from './celestialMotion'
import { createIllumination } from './illumination'
import {
  phaseForHip,
  phasePeriodMs,
  stellarPhase,
  stellarTint,
  stellarGeometry,
  scintillationGain,
} from './stellar'

const catalog = parseCatalog(catalogText)
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const time = Date.UTC(2026, 11, 14, 8, 1, 20)

describe('Catalog appearance', () => {
  it('keeps HIP identities, magnitude and response aligned with no synthetic sources', () => {
    const response = new BufferAttribute(new Float32Array(catalog.length), 1)
    const geometry = stellarGeometry(catalog, response)
    expect(geometry.getAttribute('position').count).toBe(8870)
    expect(geometry.getAttribute('response')).toBe(response)
    const p = geometry.getAttribute('photometry')
    for (const id of [25, 760, 11767, 32349, 36850, 37826, 104756]) {
      const index = catalog.findIndex((s) => s.hip === id)
      expect(p.getX(index)).toBeCloseTo(catalog[index]!.magnitude, 5)
      expect(p.getY(index)).toBe(phaseForHip(id))
    }
    geometry.dispose()
  })

  it('keeps V luminance fixed while distinguishing Castor, Pollux and unknown colors', () => {
    const cool = stellarTint(0.034),
      warm = stellarTint(0.991)
    expect(cool[2]).toBeGreaterThan(cool[0])
    expect(warm[0]).toBeGreaterThan(warm[2])
    expect(stellarTint(null)).toEqual([1, 1, 1])
    for (const bv of [-2, -0.3, 0, 0.034, 0.56, 0.991, 1.5, 3, null]) {
      const [r, g, b] = stellarTint(bv)
      expect(0.212639 * r + 0.715169 * g + 0.072192 * b).toBeCloseTo(1, 10)
    }
  })

  it('repeats at the same UTC and rate and slows with slow motion', () => {
    const t = time + 7462.125
    expect(stellarPhase(t)).toBe(stellarPhase(t + phasePeriodMs))
    expect(stellarPhase(-0.5)).toBe(stellarPhase(phasePeriodMs - 0.5))
    expect(phaseForHip(36850)).not.toBe(phaseForHip(37826))
    for (const rate of [0.01, 0.25, 0.5, 1]) {
      expect(stellarPhase(t, rate)).toBe(stellarPhase(t))
      expect(scintillationGain(true, rate)).toBe(1)
      expect(scintillationGain(false, rate)).toBe(0)
    }
  })

  it('keeps the screen cadence during travel and gently reduces amplitude', () => {
    let last = 1
    for (const rate of [2, 5, 10, 60, 600, 3600]) {
      const period = phasePeriodMs * rate
      const t = time + 7462.125
      const initial = stellarPhase(t, rate)
      const elapsed = (stellarPhase(t + 1000 * rate, rate) - initial + 1) % 1
      expect(elapsed).toBeCloseTo(1000 / phasePeriodMs, 11)
      expect(stellarPhase(t + period, rate)).toBe(initial)
      expect(stellarPhase(-125, rate)).toBe(stellarPhase(period - 125, rate))
      expect(stellarPhase(t, -rate)).toBe(initial)
      const gain = scintillationGain(true, rate)
      expect(gain).toBeLessThan(last)
      expect(gain).toBeGreaterThan(0.25)
      expect(scintillationGain(false, rate)).toBe(0)
      last = gain
    }
    expect(scintillationGain(true, 60)).toBeCloseTo(0.51, 2)
  })

  it('preserves the natural display threshold independently of observer overrides', () => {
    const sky = observeAt({ site: chicago, epochUtcMs: time }, 0)
    const lighting = createIllumination()
    function limits(skyMag: number, limit: number | null = null, sensitivity = 0) {
      lighting.setEnvironment(
        environment(sky, { ...defaultConditions, skyMag, limit, sensitivity }),
      )
      return Array.from(
        lighting.uniforms.starLimit.value.image.data as Uint16Array,
        DataUtils.fromHalfFloat,
      )
    }
    const dark = limits(21.7)
    expect(dark.at(-1)).toBeCloseTo(6.72, 1)
    expect(limits(21.7, 2, -2)).toEqual(dark)
    expect(limits(17).at(-1)).toBeLessThan(dark.at(-1)!)
    lighting.dispose()
  })
})

describe('Fractional celestial orientation', () => {
  for (const site of [chicago, { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 }]) {
    it(
      'tracks exact star positions, rotating markers and high-zoom disks at ' +
        site.latitudeDeg +
        '°',
      () => {
        const base = { site, epochUtcMs: time }
        const sky = observeAt(base, 0)
        const lighting = createIllumination()
        lighting.setEnvironment(environment(sky))
        const motion = celestialMotion(lighting.uniforms)
        motion.reset(sky)
        const eci = new Vector3(0.6, 0.8, 0)
        const at = (t: number) => {
          const { x, y, z } = rotate(eci, observeAt(base, t).eciToEnu)
          return new Vector3(x, z, -y)
        }
        const start = at(0)
        const focal = 92000
        for (const t of [0.1, 0.625, 0.999, 0.125, 0, 0.625]) {
          motion.sample(time + 1000 * t, focal)
          const expected = at(t)
          expect(eci.clone().applyMatrix3(motion.stars).distanceTo(expected)).toBeLessThan(1e-8)
          expect(start.clone().applyQuaternion(motion.change).distanceTo(expected)).toBeLessThan(
            1e-8,
          )
          const { x, y, z } = horizontalToEnu(lunarAt(observeAt(base, t)))
          expect(
            new Vector3(x, z, -y).distanceTo(lighting.uniforms.moon.value) * focal,
          ).toBeLessThan(0.2)
        }
        const first = motion.stars.clone()
        motion.reset(observeAt(base, 1))
        expect(eci.clone().applyMatrix3(motion.stars).distanceTo(at(1))).toBeLessThan(1e-8)
        motion.reset(sky)
        motion.sample(time + 625, focal)
        expect(motion.stars.equals(first)).toBe(true)
        lighting.dispose()
      },
    )
  }
  it('can rotate stars without invalidating the wide background or sky brightness grid', () => {
    const s = observeAt({ site: chicago, epochUtcMs: time }, 0)
    const lighting = createIllumination()
    lighting.setEnvironment(environment(s, { ...defaultConditions, sunlight: false }))
    const motion = celestialMotion(lighting.uniforms)
    motion.reset(s)
    const first = motion.stars.clone(),
      version = lighting.uniforms.skyLight.value.version
    expect(motion.sample(time + 600, 500)).toBe(false)
    expect(first.equals(motion.stars)).toBe(false)
    expect(motion.sample(time + 600, 92000)).toBe(true)
    expect(lighting.uniforms.sun.value.toArray()).toEqual([0, -1, 0])
    expect(lighting.uniforms.skyLight.value.version).toBe(version)
    lighting.dispose()
  })
})
