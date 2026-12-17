import { describe, expect, it } from 'vitest'
import { horizontalToEnu } from '../astronomy/frames'
import { directLight, type SurfaceBeam, type SurfaceLight } from '../simulation/surfaces'
import { createLandscape } from './landscape'

const beam: SurfaceBeam = {
  direction: horizontalToEnu({ azimuthDeg: 357, altitudeDeg: 40 }),
  normalLux: 0.015,
  color: [-0.15, 1.3, 0.45],
  blocked: false,
}
const light: SurfaceLight = {
  beams: [beam],
  scattered: Float32Array.from({ length: 72 }, (_, i) => 0.001 / (i + 1)),
  baselineLux: 0.001,
  ambient: new Float32Array(72),
  daylight: [],
}

describe('Panoramic light inputs', () => {
  it('separates direct and scattered response without changing the source or keeping stale light', () => {
    const { uniforms, update } = createLandscape()
    const { landscapeScale, landscapeSky, beamCount, beamLights } = uniforms
    update({ light, mode: 'both', gain: 1 })
    expect(landscapeScale.value).toBe(1000)
    expect(beamCount.value).toBe(1)
    expect(landscapeSky.value).toEqual(light.scattered)
    const original = beamLights.value.slice()
    expect(original[0]).toBeLessThan(0)
    update({ light, mode: 'direct', gain: 100 })
    expect(landscapeScale.value).toBe(100000)
    expect(beamLights.value).toEqual(original)
    expect(landscapeSky.value.every((x) => x === 0)).toBe(true)
    update({ light, mode: 'scattered', gain: 1 })
    expect(beamCount.value).toBe(0)
    expect(landscapeSky.value[3]).toBeGreaterThan(0)
    expect(landscapeSky.value).toEqual(light.scattered)
    update({ light, mode: 'sky', gain: 1 })
    expect(landscapeScale.value).toBe(0)
    update({ light, mode: 'both', gain: 1 })
    expect(beamLights.value).toEqual(original)
    update(null)
    expect(landscapeScale.value).toBe(0)
    expect(beamCount.value).toBe(0)
  })
  it('supports zero extinction, a bright ambient sky, and a zero-power frame', () => {
    const { uniforms, update } = createLandscape()
    const clear = { ...light, scattered: new Float32Array(72), baselineLux: 0 }
    update({ light: clear, mode: 'both', gain: 1 })
    expect(uniforms.beamCount.value).toBe(1)
    expect(uniforms.landscapeScale.value).toBe(1000)
    update({ light: clear, mode: 'scattered', gain: 1 })
    expect(uniforms.landscapeScale.value).toBe(0)
    update({ light: { ...clear, baselineLux: 100 }, mode: 'both', gain: 1 })
    expect(uniforms.landscapeScale.value).toBe(0.01)
    update({ light: { ...clear, beams: [] }, mode: 'both', gain: 1 })
    expect(uniforms.landscapeScale.value).toBe(0)
    expect(uniforms.beamCount.value).toBe(0)
  })
  it('refreshes the photographic reference at a paused UTC without altering the beams', () => {
    const { uniforms, update } = createLandscape()
    const frame: Parameters<typeof update>[0] = { light, mode: 'both', gain: 1 }
    update(frame, 0.001)
    const beams = uniforms.beamLights.value.slice()
    update(frame, 0.0014)
    expect(uniforms.landscapeScale.value).toBeCloseTo(1 / 0.0014)
    expect(uniforms.beamLights.value).toEqual(beams)
    update(frame, 0.001)
    expect(uniforms.landscapeScale.value).toBe(1000)
    expect(uniforms.beamLights.value).toEqual(beams)
  })
  it('clears scattered light as soon as the inspection gain reaches zero', () => {
    const { uniforms, update } = createLandscape()
    const { landscapeScale, landscapeSky, beamCount } = uniforms
    update({ light, mode: 'both', gain: 1 })
    expect(landscapeScale.value).toBe(1000)
    expect(landscapeSky.value).toEqual(light.scattered)
    expect(beamCount.value).toBe(1)
    update({ light, mode: 'both', gain: 0 })
    expect(beamCount.value).toBe(0)
    expect(landscapeSky.value.every((c) => !c)).toBe(true)
    expect(landscapeScale.value).toBe(0)
  })
  it('preserves the cosine-weighted beam on front-facing slopes through north and across local occlusion', () => {
    const { uniforms, update } = createLandscape()
    const beams = Array.from({ length: 650 }, (_, i) => ({
      ...beam,
      normalLux: (beam.normalLux * (1 + i / 650)) / 650,
      direction: horizontalToEnu({ azimuthDeg: 356 + i / 80, altitudeDeg: 40 + i / 130 }),
      blocked: i % 3 === 1,
    }))
    const { beamCount, beamDirections, beamLights } = uniforms
    update({ light: { ...light, beams }, mode: 'direct', gain: 1 })
    expect(beamCount.value).toBe(8)
    for (const distant of [false, true]) {
      const n = horizontalToEnu({ azimuthDeg: 340, altitudeDeg: 50 })
      const exact = directLight(distant ? beams.map((b) => ({ ...b, blocked: false })) : beams, n)
      const accum = [0, 0, 0, 0]
      const d = beamDirections.value
      for (let i = 0; i < 4 * beamCount.value; i += 4) {
        if (!distant && d[i + 3]) continue
        const factor = Math.max(0, d[i]! * n.x + d[i + 1]! * n.y + d[i + 2]! * n.z)
        for (let j = 0; j < 4; j++) accum[j] = accum[j]! + beamLights.value[i + j]! * factor
      }
      for (let j = 0; j < 4; j++) expect(accum[j]! / exact[j]!).toBeCloseTo(1, 5)
    }
  })
})
