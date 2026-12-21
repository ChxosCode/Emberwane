import { describe, expect, it } from 'vitest'
import { buildAurora } from './curtains'
import { sampleAurora } from './sampling'
import { bottomKm, topKm, type AuroraFrame, type Column } from './types'

function column(x: number, y: number, intensity = 1): Column {
  return {
    bottom: { x, y, z: bottomKm },
    top: { x, y, z: topKm },
    along: x,
    green: intensity,
    violet: intensity,
    red: intensity,
  }
}

function frame(...strips: AuroraFrame['strips']): AuroraFrame {
  return { strips, seconds: 0, quiet: false, excitation: 1 }
}

const strip = [column(-100, 100), column(100, 100, 3)] as const
const sky = frame(strip)
const dark = { green: 0, violet: 0, red: 0 }
const north = (z: number) => ({ x: 0, y: 100, z })

describe('broad directional aurora emission', () => {
  it('interpolates each emission component at its own height', () => {
    expect(sampleAurora(sky, north(100)).green).toBeCloseTo(2, 10)
    expect(sampleAurora(sky, north(130)).green).toBeCloseTo(2 / Math.E, 10)
    expect(sampleAurora(sky, north(98)).violet).toBeCloseTo(2, 10)
    expect(sampleAurora(sky, north(260)).red).toBeCloseTo(2, 10)
    expect(sampleAurora(sky, { x: 1, y: 1, z: 2.6 }).red).toBeCloseTo(3, 10)
  })

  it('counts shared diagonals, interior columns and the ring seam once', () => {
    const mid = north((bottomKm + topKm) / 2)
    const expected = 2 * Math.exp(-(((mid.z - 260) / 85) ** 2))
    expect(sampleAurora(sky, mid).red).toBeCloseTo(expected, 10)
    const center = column(0, 100, 2)
    const [left, right] = strip
    const divided = frame([left, center, right])
    const ring = frame([center, right, column(0, -100), left, center])
    for (const panels of [divided, ring]) {
      expect(sampleAurora(panels, north(100)).green).toBeCloseTo(2, 10)
      expect(sampleAurora(panels, north(260)).red).toBeCloseTo(2, 10)
    }
  })

  it('adds overlapping front and back faces and rejects misses and tangencies', () => {
    expect(sampleAurora(frame(strip, [...strip].reverse()), north(100)).green).toBeCloseTo(4, 10)
    for (const z of [-20, 0, 50, 80, 420, 450]) expect(sampleAurora(sky, north(z))).toEqual(dark)
    expect(sampleAurora(sky, { x: 101, y: 100, z: 100 })).toEqual(dark)
    const behind = frame(
      strip.map((c) => ({
        ...c,
        bottom: { x: c.bottom.x, y: -100, z: -bottomKm },
        top: { x: c.top.x, y: -100, z: -topKm },
      })),
    )
    expect(sampleAurora(behind, north(100))).toEqual(dark)
    const tangent = frame([column(0, 50), column(0, 100)])
    expect(sampleAurora(tangent, north(100))).toEqual(dark)
  })

  it('finds the brightest green column of a geographic arc and the dark sky opposite', () => {
    const arc = buildAurora(
      {
        revision: 1,
        form: 'arc',
        seed: 1729,
        kp: 1,
        activity: 1,
        brightness: 1,
        motion: 1,
        quality: 'standard',
        placement: { kind: 'oval' },
      },
      { latitudeDeg: 62, longitudeDeg: -148, elevationM: 0 },
      Date.UTC(2026, 11, 14, 10),
    )
    const peak = arc.strips[0]!.reduce((a, b) => (a.green > b.green ? a : b))
    const t = (100 - bottomKm) / (topKm - bottomKm)
    const { bottom, top } = peak
    const x = bottom.x + (top.x - bottom.x) * t
    const y = bottom.y + (top.y - bottom.y) * t
    const z = bottom.z + (top.z - bottom.z) * t
    expect(peak.green).toBeGreaterThan(0)
    expect(sampleAurora(arc, { x, y, z }).green).toBeCloseTo(peak.green, 8)
    expect(sampleAurora(arc, { x: -x, y: -y, z })).toEqual(dark)
  })
})
