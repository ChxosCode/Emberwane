import { describe, expect, it } from 'vitest'
import { horizontalToEnu } from '../astronomy/frames'
import type { Vec3 } from '../astronomy/vector'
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

// Mirror addDirectLight in landscape.glsl at a given surface normal.
function packedLight(
  { beamCount, beamDirections, beamLights }: ReturnType<typeof createLandscape>['uniforms'],
  n: Vec3,
  distant = false,
) {
  const accum = [0, 0, 0, 0]
  const d = beamDirections.value
  for (let i = 0; i < 4 * beamCount.value; i += 4) {
    if (!distant && d[i + 3]) continue
    const factor = Math.max(0, d[i]! * n.x + d[i + 1]! * n.y + d[i + 2]! * n.z)
    for (let j = 0; j < 4; j++) accum[j] = accum[j]! + beamLights.value[i + j]! * factor
  }
  return accum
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
    update({ light: { ...light, beams }, mode: 'direct', gain: 1 })
    expect(uniforms.beamCount.value).toBe(8)
    for (const distant of [false, true]) {
      const n = horizontalToEnu({ azimuthDeg: 340, altitudeDeg: 50 })
      const exact = directLight(distant ? beams.map((b) => ({ ...b, blocked: false })) : beams, n)
      const accum = packedLight(uniforms, n, distant)
      for (let j = 0; j < 4; j++) expect(accum[j]! / exact[j]!).toBeCloseTo(1, 5)
    }
  })
  it('keeps four differently tinted fireballs distinct on steep slopes and across obstructions', () => {
    const { uniforms, update } = createLandscape()
    // Grouping on just one axis would merge two opposite directions here.
    const beams: SurfaceBeam[] = [0, 90, 180, 270].flatMap((azimuthDeg, i) =>
      [false, true].map((blocked) => ({
        direction: horizontalToEnu({ azimuthDeg, altitudeDeg: 30 }),
        color: i % 2 ? beam.color : ([1.4, 0.8, -0.02] as const),
        normalLux: beam.normalLux * (1 + i) * (blocked ? 0.5 : 1),
        blocked,
      })),
    )
    update({ light: { ...light, beams }, mode: 'both', gain: 1, multiple: true })
    expect(uniforms.beamCount.value).toBe(8)
    for (const distant of [false, true]) {
      const visible = distant ? beams.map((b) => ({ ...b, blocked: false })) : beams
      for (const azimuthDeg of [0, 90, 180, 270]) {
        for (const altitudeDeg of [0, 20, 90]) {
          const n = horizontalToEnu({ azimuthDeg, altitudeDeg })
          const exact = directLight(visible, n)
          const packed = packedLight(uniforms, n, distant)
          for (let j = 0; j < 4; j++) expect(packed[j]).toBeCloseTo(exact[j]!, 7)
        }
      }
    }
  })
  it('bounds a 32-event shutter, preserves flux and rebuilds the same beams after a seek', () => {
    const { uniforms, update } = createLandscape()
    const beams = Array.from({ length: 32 * 26 }, (_, i) => ({
      ...beam,
      direction: horizontalToEnu({
        azimuthDeg: (360 * Math.floor(i / 26)) / 32 + (i % 26) / 52,
        altitudeDeg: 30,
      }),
      normalLux: beam.normalLux / 26,
    }))
    const frame = { light: { ...light, beams }, mode: 'direct', gain: 1, multiple: true } as const
    update(frame)
    expect(uniforms.beamCount.value).toBe(8)
    const directions = uniforms.beamDirections.value.slice()
    const colors = uniforms.beamLights.value.slice()
    const up = { x: 0, y: 0, z: 1 }
    const exact = directLight(beams, up)
    const packed = packedLight(uniforms, up)
    for (let j = 0; j < 4; j++) expect(packed[j]! / exact[j]!).toBeCloseTo(1, 5)
    for (let azimuthDeg = 0; azimuthDeg < 360; azimuthDeg += 5) {
      const n = horizontalToEnu({ azimuthDeg, altitudeDeg: 20 })
      const ratio = packedLight(uniforms, n)[3]! / directLight(beams, n)[3]
      expect(Math.abs(ratio - 1)).toBeLessThan(0.04)
    }
    update({ ...frame, light: { ...light, beams: [{ ...beam, normalLux: 0 }] } })
    expect(uniforms.beamCount.value).toBe(0)
    update(frame)
    expect(uniforms.beamDirections.value).toEqual(directions)
    expect(uniforms.beamLights.value).toEqual(colors)
  })
})
