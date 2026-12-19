import { describe, expect, it } from 'vitest'
import { DEG } from '../astronomy/frames'
import { createFlightQuery } from '../simulation/flights/region'
import { flightObserver } from '../simulation/flights/observer'
import { breakupDefaults } from '../simulation/fragmentation/settings'
import {
  empiricalSolution,
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
} from '../simulation/solutions'
import { defaultConditions } from '../simulation/visibility/environment'
import { assessFlight, assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import { maskFixture } from './maskFixture'
import {
  clearHorizon,
  horizonProfile,
  obstructionFor,
  terrainBlocks,
  terrainFromAlpha,
} from './obstruction'
import { band, bearingU, elevationAt, horizonV, maskV } from './projection'
import { landscapes } from './registry'
import { denseReading } from './visibilityReference'

const valley = maskFixture('mountain-valley')
const archived = maskFixture('valley-v1')
const prairie = maskFixture('open-prairie')
const meadow = landscapes['open-prairie'].projection
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const south = { ...defaultConditions, azimuthDeg: 180 }
const start = Date.UTC(2026, 11, 14, 8)
const query = createFlightQuery(site, 837294)
function flightAt(second: number, id: string) {
  const t = start + second * 1000
  return query(t, t + 1000).find((f) => f.entry.id === 'GEM.1.v1.837294.stream.' + id)!
}

// Independent reference: walk every column and integrate each solid run.
// Preserve the order of floating-point additions for an exact comparison.
function checkSummary(mask: ReturnType<typeof terrainFromAlpha>) {
  const { width, height, projection } = mask
  const firstOpen = new Float32Array(width)
  const top = new Float32Array(width)
  let highestDeg = 0
  let blocked = 0
  for (let x = 0; x < width; x++) {
    const solid = (y: number) => {
      const index = (height - 1 - y) * width + x
      return mask.alpha[index >>> 3]! & (1 << (index & 7))
    }
    const angle = (y: number, offset: number) =>
      Math.max(0, elevationAt(projection, (x + offset) / width, y / height))
    let first = height
    let last = 0
    let y = Math.floor(height * horizonV(projection))
    while (y < height) {
      if (!solid(y)) {
        first = Math.min(first, y)
        y++
        continue
      }
      const start = y
      while (y < height && solid(y)) y++
      last = y
      const peak = angle(y, 0.5)
      highestDeg = Math.max(highestDeg, peak)
      blocked += Math.sin(peak * DEG) - Math.sin(angle(start, 0.5) * DEG)
    }
    firstOpen[x] = Math.min(angle(first, 0), angle(first, 1))
    top[x] = Math.max(angle(last, 0), angle(last, 1))
  }
  expect(mask.columns).toEqual({ firstOpen, top })
  expect(mask.stats).toEqual({ highestDeg, openFraction: Math.max(0, 1 - blocked / width) })
}

describe('Angular landscape masks', () => {
  it('matches every interval and column of both landscapes and the archived valley', () => {
    for (const mask of [valley, prairie, archived]) checkSummary(mask)
  })

  it('preserves solid, empty and alternating columns at byte boundaries and the seam', () => {
    const height = 31
    for (const width of [16, 17]) {
      const alpha = Uint8Array.from({ length: width * height }, (_, index) => {
        const x = index % width
        const y = Math.floor(index / width)
        const covered =
          x === 0 ||
          (x === 7 && y !== 12) ||
          (x === 8 && y % 2 === 0) ||
          (x === width - 1 && y === 0)
        return covered ? 128 : 127
      })
      for (const projection of [meadow, 'valley'] as const) {
        const mask = terrainFromAlpha(width, height, alpha, projection, 180)
        checkSummary(mask)
        const raw = { width, height, alpha, projection, centerAzimuthDeg: 180 }
        expect(horizonProfile(raw)).toEqual(horizonProfile(mask))
        for (const azimuthDeg of [359.999, 0, 0.001]) {
          const ray = { azimuthDeg, altitudeDeg: 1 }
          expect(terrainBlocks(mask, ray)).toBe(terrainBlocks(raw, ray))
        }
      }
    }
  })

  it('keeps the archived projection separate from both full-turn panoramas', () => {
    for (const azimuth of [0, 90, 180, 270, 359.9, -360, 720]) {
      expect(bearingU('valley', azimuth + 120)).toBeCloseTo(bearingU('valley', azimuth), 10)
      const projection = landscapes['mountain-valley'].projection
      expect(bearingU(projection, azimuth + 120)).not.toBeCloseTo(bearingU(projection, azimuth), 10)
      expect(bearingU(projection, azimuth + 360)).toBeCloseTo(bearingU(projection, azimuth), 10)
      expect(bearingU(meadow, azimuth + 360)).toBeCloseTo(bearingU(meadow, azimuth), 10)
    }
    expect(bearingU(meadow, 0)).toBe(0.5)
    expect(bearingU(meadow, 180)).toBe(0)
    for (const alt of [0, 0.3, 7.5, 15.9, 16]) {
      expect(maskV(meadow, 0.5, alt) * 364).toBeCloseTo(((alt + 56) * 1638) / 72 - (1638 - 364), 10)
    }
    expect(maskV('valley', 0, 1)).toBeCloseTo(0.362 + DEG * 1.23, 12)
    expect(maskV('valley', 0.5, 1)).toBeCloseTo(0.362 + DEG * 1.48, 12)
  })
  it('integrates solid angle across openings and preserves binary coverage over a worker copy', () => {
    // A fully open interval between two opaque rows at 0–4° and 8–12°.
    const mask = terrainFromAlpha(1, 4, Uint8Array.of(0, 128, 127, 255), meadow)
    const visible = 1 - Math.sin(4 * DEG) - Math.sin(12 * DEG) + Math.sin(8 * DEG)
    expect(mask.stats.openFraction).toBeCloseTo(visible, 13)
    expect(mask.stats.highestDeg).toBe(12)
    expect(mask.alpha.byteLength).toBe(1)
    const copy = structuredClone(mask)
    const blocked = obstructionFor(copy)
    expect(blocked).toBe(obstructionFor(copy))
    expect(blocked).not.toBe(obstructionFor(mask))
    for (const azimuthDeg of [0, 180, 359.999]) {
      expect(
        [-1, 0, 2, 6, 10, 12, 16, 90].map((altitudeDeg) => blocked({ azimuthDeg, altitudeDeg })),
      ).toEqual([true, true, true, false, true, false, false, false])
    }
    expect(horizonProfile(copy, 4)).toEqual([12, 12, 12, 12])
    expect(clearHorizon.stats.openFraction).toBe(1)
    expect(obstructionFor(clearHorizon).crossings).toBeUndefined()
    expect(() => terrainFromAlpha(1, 1, new Uint8Array())).toThrow(RangeError)
    expect(() => terrainFromAlpha(0, 1, new Uint8Array())).toThrow(RangeError)
    expect(() => horizonProfile(mask, 0)).toThrow(RangeError)
  })
  it('finds a thin obstruction across true north with one probe on each side of each edge', () => {
    const alpha = new Uint8Array(360)
    alpha[180] = 255
    const mask = terrainFromAlpha(360, 1, alpha, meadow)
    const blocked = obstructionFor(mask)
    const samples: number[] = []
    blocked.crossings!(
      0,
      100,
      (t) => ({ altitudeDeg: 3, azimuthDeg: (359 + t * 0.04) % 360 }),
      (t) => samples.push(t),
    )
    expect(samples).toHaveLength(4)
    expect(samples[0]).toBeCloseTo(25, 1)
    expect(samples[3]).toBeCloseTo(50, 1)
    expect(horizonProfile(mask, 4)).toEqual([16, 0, 0, 0])
    let count = 0
    blocked.crossings!(
      0,
      100,
      (t) => {
        count++
        return { altitudeDeg: 45, azimuthDeg: t }
      },
      () => {
        throw Error('Overhead flight')
      },
    )
    expect(count).toBe(2)
  })
  it('follows a rotated band through its image seam in either direction', () => {
    const alpha = new Uint8Array(360 * 4)
    // One-degree strip on either side of the wrap, with a gap below it.
    alpha[360] = alpha[719] = 255
    const mask = terrainFromAlpha(360, 4, alpha, band(-70, 40), 91)
    const blocked = obstructionFor(structuredClone(mask))
    expect(horizonProfile(mask, 360)[271]).toBe(30)
    expect(blocked({ azimuthDeg: 271, altitudeDeg: 25 })).toBe(true)
    expect(blocked({ azimuthDeg: 271, altitudeDeg: 15 })).toBe(false)
    for (const direction of [-1, 1]) {
      const samples: number[] = []
      blocked.crossings!(
        0,
        100,
        (t) => ({ altitudeDeg: 25, azimuthDeg: 271 + direction * (t * 0.04 - 2) }),
        (t) => samples.push(t),
      )
      expect(samples).toHaveLength(4)
      expect(samples[0]).toBeCloseTo(25, 1)
      expect(samples[3]).toBeCloseTo(75, 1)
    }
  })
  it('checks the original masks, including the archived valley forest seam', () => {
    expect(archived.stats.openFraction).toBeCloseTo(0.9232971477, 7)
    expect(archived.stats.highestDeg).toBeCloseTo(28.9472, 4)
    expect(prairie.stats.openFraction).toBeGreaterThan(0.95)
    expect(prairie.stats.highestDeg).toBeLessThan(11)
    expect(prairie.alpha.byteLength).toBe((8192 * 364) / 8)
    const profile = horizonProfile(archived, 360)
    expect(profile[180]).toBeGreaterThan(20)
    expect(profile[0]).toBeLessThan(1)
    for (const azimuthDeg of [-180, 60, 180, 300, 540]) {
      expect(terrainBlocks(archived, { azimuthDeg, altitudeDeg: 12 })).toBe(true)
      expect(terrainBlocks(prairie, { azimuthDeg, altitudeDeg: 12 })).toBe(false)
    }
  })
  it('resolves different peaks around the new valley and solid coverage across south', () => {
    expect(valley.stats.openFraction).toBeCloseTo(0.919047643, 7)
    expect(valley.stats.highestDeg).toBeCloseTo(26.735294, 5)
    expect(valley.alpha.byteLength).toBe((8192 * 816) / 8)
    const profile = horizonProfile(valley, 360)
    expect([0, 120, 240].map((i) => Number(profile[i]!.toFixed(2)))).toEqual([3.57, 0.57, 3.84])
    for (const azimuthDeg of [179.999, 180, -180, 180.001]) {
      expect(terrainBlocks(valley, { azimuthDeg, altitudeDeg: 12 })).toBe(true)
      expect(terrainBlocks(valley, { azimuthDeg, altitudeDeg: 28 })).toBe(false)
    }
  })
  it('keeps the three tall firs upright from the horizon to their crowns', () => {
    // A hooked crown leaves a gap above the trunk even if its peak is unchanged.
    for (const [bearing, height] of [
      [66.35, 24],
      [180.28, 27],
      [300.61, 18],
    ] as const) {
      const x = Math.floor(bearingU(valley.projection, bearing) * valley.width)
      expect(valley.columns.firstOpen[x]).toBeGreaterThan(height - 1)
    }
  })
})

describe('Terrain-boundary assessment of the seeded Chicago Geminids', () => {
  it('keeps the southern meteor selected at the same UTC through a prairie-valley-prairie round trip', () => {
    const flight = flightAt(228, '2z03km.2.7.1')
    const env = environmentAtPeak(flight, site, south)
    const open = assessFlight(flight, observer, env, obstructionFor(prairie))
    expect(open).toEqual(assessFlight(flight, observer, env, obstructionFor(clearHorizon)))
    expect(open.receivedMag).toBeCloseTo(-0.924, 3)
    expect(open.probability).toBeCloseTo(0.9692183, 6)
    expect(open.seen).toBe(true)
    expect(Math.floor(open.bestMs)).toBe(start + 228871)
    const hidden = assessFlight(flight, observer, env, obstructionFor(valley))
    expect(hidden.flight).toBe(open.flight)
    expect(hidden.receivedMag).toBe(Infinity)
    expect(hidden.probability).toBe(0)
    expect(hidden.seen).toBe(false)
    expect(assessFlight(flight, observer, env, obstructionFor(structuredClone(prairie)))).toEqual(
      open,
    )
  })
  it('matches a dense reference through narrow gaps and a grazing texel corner', () => {
    for (const [second, id] of [
      [2069, '2z03pq.5.12.0'],
      [2734, '2z03rl.15.14.1'],
      [2033, '2z03pn.9.3.0'],
    ] as const) {
      const flight = flightAt(second, id)
      const env = environmentAtPeak(flight, site, south)
      const blocked = obstructionFor(archived)
      const coarse = assessFlight(flight, observer, env, (d) => blocked(d))
      const full = assessFlight(flight, observer, env, blocked)
      const reference = denseReading(flight, observer, env, blocked, 0.01)
      expect(full.probability).toBeGreaterThan(coarse.probability)
      expect(full.probability).toBeCloseTo(reference.probability, 4)
      expect(full.receivedMag).toBeCloseTo(reference.receivedMag, 3)
      expect(Math.abs(full.bestMs - reference.bestMs)).toBeLessThan(0.02)
      if (second === 2069) {
        expect(Math.floor(full.bestMs)).toBe(start + 2069540)
        expect(full.probability).toBeCloseTo(0.8608, 4)
        expect(coarse.probability).toBeCloseTo(0.0421, 4)
      }
      const diagnostic = assessSolution(empiricalSolution(flight.entry)!, observer, env, blocked)
      expect(diagnostic.probability).toBeCloseTo(full.probability, 6)
    }
  })
  it('recovers the brief opening in the painted valley at 08:43:34 UTC', () => {
    const flight = flightAt(2614, '2z03r9.13.4.0')
    const env = environmentAtPeak(flight, site, south)
    const blocked = obstructionFor(valley)
    const coarse = assessFlight(flight, observer, env, (d) => blocked(d))
    const result = assessFlight(flight, observer, env, blocked)
    const reference = denseReading(flight, observer, env, blocked, 0.01)
    // The ray clears the canopy for about 52 ms before the hidden intrinsic peak.
    expect(blocked(observer.measure(flight, result.bestMs - 55))).toBe(true)
    expect(blocked(observer.measure(flight, result.bestMs))).toBe(false)
    expect(blocked(observer.measure(flight, flight.peakMs))).toBe(true)
    expect(result.bestMs - start).toBeCloseTo(2614335.665, 2)
    expect(result.probability).toBeCloseTo(0.08179, 5)
    expect(coarse.probability).toBeCloseTo(0.000282, 6)
    expect(result.probability).toBeGreaterThan(200 * coarse.probability)
    expect(result.probability).toBeCloseTo(reference.probability, 4)
    expect(result.receivedMag).toBeCloseTo(reference.receivedMag, 3)
    expect(Math.abs(result.bestMs - reference.bestMs)).toBeLessThan(0.02)
  })
  it('scores compact and diagnostic solutions identically for intact and fragmented tracks', () => {
    const flight = flightAt(2069, '2z03pq.5.12.0')
    const env = environmentAtPeak(flight, site, south)
    const blocked = obstructionFor(valley)
    for (const breakup of [
      undefined,
      { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 0.5 },
    ]) {
      const compact = motionSolution(solveMotion(flight.entry, 'thermal', 'reference', 0, breakup))
      const diagnostic = numericalSolution(
        solveTrace(flight.entry, 'thermal', undefined, breakup ? { breakup } : {}),
      )
      if (breakup) expect(diagnostic.system!.branches.length).toBeGreaterThan(1)
      expect(assessSolution(compact, observer, env, blocked)).toEqual(
        assessSolution(diagnostic, observer, env, blocked),
      )
    }
  })
})

it('checks a long low-radiant grazer without stepping through every millisecond', () => {
  const limb = { latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 }
  const obs = flightObserver(limb)
  const grazer = createFlightQuery(limb, 837294)(start, start + 60000).find((f) =>
    f.entry.id.endsWith('2z03jx.62.-5.0'),
  )!
  const duration = grazer.endMs - grazer.onsetMs
  expect(duration).toBeGreaterThan(15000)
  const blocked = obstructionFor(archived)
  let count = 0
  const times: number[] = []
  blocked.crossings!(
    grazer.onsetMs,
    grazer.endMs,
    (ms) => {
      count++
      return obs.measure(grazer, ms)
    },
    (ms) => times.push(ms),
  )
  expect(count).toBeLessThan(duration / 4)
  expect(times.length).toBeGreaterThan(30)
  for (let i = 0; i < times.length; i += 2) {
    const lo = times[i]!,
      hi = times[i + 1]!
    expect(hi - lo).toBeLessThanOrEqual(0.01)
    expect(blocked(obs.measure(grazer, lo))).not.toBe(blocked(obs.measure(grazer, hi)))
  }
})

it('rotates horizon profiles and scientific rays together without changing openness', () => {
  const alpha = new Uint8Array(360 * 4)
  alpha.fill(255, 3 * 360 + 178, 3 * 360 + 183)
  const north = terrainFromAlpha(360, 4, alpha, meadow)
  const east = terrainFromAlpha(360, 4, alpha, meadow, 90)
  const ray = { azimuthDeg: 90, altitudeDeg: 1 }
  expect(terrainBlocks(north, ray)).toBe(false)
  expect(terrainBlocks(east, ray)).toBe(true)
  expect(horizonProfile(east, 360)[90]).toBe(4)
  expect(horizonProfile(east, 360)[0]).toBe(0)
  expect(east.stats).toEqual(north.stats)
})
