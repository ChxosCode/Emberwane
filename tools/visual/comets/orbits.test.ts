import { KM_PER_AU } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import { cometCatalog } from '../../../src/astronomy/comets/catalog'
import { dustOrbits } from '../../../src/astronomy/comets/data/dustOrbits'
import { orbitAt } from '../../../src/astronomy/comets/orbits'
import { trajectoryAt } from '../../../src/astronomy/comets/trajectory'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { dot, magnitude, subtract } from '../../../src/astronomy/vector'

// Withheld NASA/JPL Horizons geometric Sun-centered vectors. Physical UTC,
// ICRF km and km/s. Includes a 12 h interval straddling the June 1997 leap.
// prettier-ignore
const probes = [
  ['neowise', '2020-01-02T01:30Z', -329996380.05444, 153813193.76524, -329310723.97765, 16.9079787357, -0.3519557954, 15.8789754673],
  ['neowise', '2020-06-06T13:30Z', -39398125.69249, 101348048.86717, -50267263.5768, 30.9944536983, -16.664064989, 31.2229608959],
  ['neowise', '2020-07-03T16:30Z', 31684489.89687, 12365938.52409, 28038445.76559, 11.1219852138, -74.0791234798, 20.1904036596],
  ['hale-bopp', '1996-08-03T01:30Z', 113781229.14109, -508906243.74105, -107430229.81801, -4.4601710044, 15.8803967553, 14.9017212271],
  ['hale-bopp', '1997-04-01T03:00Z', -18199938.59966, 38576098.75529, 129935931.4528, -7.4942462846, 41.2662828371, -13.305809672],
  ['hale-bopp', '1997-06-30T22:30Z', -46098264.97748, 249604794.88921, -70721705.8485, -0.938051241, 15.0990296531, -27.816226127],
  ['mcnaught', '2006-07-03T01:30Z', -21020303.0496, -487834358.12199, -197603304.68445, 1.9218116543, 18.4287964502, 12.677292693],
  ['mcnaught', '2006-12-18T13:30Z', 8292987.37883, -120134701.40957, 13707696.7878, 1.5396114589, 43.894036069, 16.1568771153],
  // Independent 15-minute C.1 perihelion query, rotated from J2000 ecliptic
  // to ICRF with the Horizons table's 84381.448 arcsecond obliquity.
  ['mcnaught', '2007-01-12T18:45Z', 3266434.50006, 17138981.63996, 18653442.26742, -17.688029625, 75.2554820165, -66.451266891],
  ['mcnaught', '2007-01-12T19:15Z', 3234554.03636, 17274219.77821, 18533589.81330, -17.7346318086, 75.0087918692, -66.7178411932],
] as const

describe('C.2.2 geometric launch states', () => {
  it('matches withheld vectors through prehistory, changing cadence and perihelion', () => {
    for (const [id, utc, x, y, z, vx, vy, vz] of probes) {
      const t = Date.parse(utc)
      const track = dustOrbits[id]
      expect(track.rows.some(([h]) => track.startUtcMs + h * 3_600_000 === t)).toBe(false)
      const { position, velocity } = orbitAt(id, t)!
      expect(magnitude(subtract(position, { x, y, z }))).toBeLessThan(0.1)
      expect(magnitude(subtract(velocity, { x: vx, y: vy, z: vz }))).toBeLessThan(0.000015)
    }
  })

  it.each(cometCatalog)('bounds $name launch history without exposing guard dates', (a) => {
    const begin = a.startUtcMs - 151 * MS_PER_DAY
    const end = a.untilUtcMs + MS_PER_DAY
    expect(dustOrbits[a.id].solution).toBe(a.solution)
    for (const t of [begin, end]) {
      expect(orbitAt(a.id, t)).not.toBeNull()
      expect(trajectoryAt(a, t)).toBeNull()
    }
    for (const t of [begin - 1, end + 1, NaN, Infinity, -Infinity]) {
      expect(orbitAt(a.id, t)).toBeNull()
    }
  })

  it.each(cometCatalog)('recovers the geometric $name perihelion to the catalog minute', (a) => {
    const slope = (t: number) => {
      const { position, velocity } = orbitAt(a.id, t)!
      return dot(position, velocity)
    }
    expect(slope(a.perihelionUtcMs - 30_000)).toBeLessThan(0)
    expect(slope(a.perihelionUtcMs + 30_000)).toBeGreaterThan(0)
  })

  it.each(cometCatalog)('matches the delayed $name solar distance at reception', (a) => {
    for (const utc of [a.startUtcMs, a.perihelionUtcMs, a.closestUtcMs, a.untilUtcMs - 1]) {
      const head = trajectoryAt(a, utc)!
      const delayMs = (1000 * magnitude(head.eciKm)) / 299792.458
      const emission = orbitAt(a.id, utc - delayMs)!
      const deltaKm = Math.abs(magnitude(emission.position) - head.heliocentricAu * KM_PER_AU)
      expect(deltaKm).toBeLessThan(100)
    }
  })
})
