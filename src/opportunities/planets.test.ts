import { expect, it } from 'vitest'
import { chicago } from '../exploration/places'
import { generateOpportunities } from './generate'
import { planetCandidates } from './planets'
import { sampleAt } from './sample'

const at = (utc: string, site = chicago.site) => planetCandidates(sampleAt(site, Date.parse(utc)))

it('finds the crescent and Venus in Chicago on May 18 at 9 pm CDT', () => {
  const [pair] = at('2026-05-19T02:00Z')
  expect(pair).toMatchObject({ family: 'moon-planet', title: 'Crescent Moon and Venus' })
  expect(pair!.cue).toContain('below and left')
  expect(pair!.targets.map((p) => p.name)).toEqual(['Moon', 'Venus'])
  expect(pair!.metrics!.moonFraction).toBeCloseTo(0.074, 3)
  expect(pair!.metrics!.separationDeg).toBeCloseTo(2.436, 2)
  expect(pair!.metrics!.minAltitudeDeg).toBeCloseTo(17.05, 2)
  expect(pair!.quality).toBeGreaterThan(0.85)
  // Same close approach while the Sun is above the horizon.
  expect(at('2026-05-19T01:00Z')).toEqual([])
})

it('drops Jupiter behind the Moon and near its limb, but keeps clear views by time and site', () => {
  const bogota = { latitudeDeg: 4.71, longitudeDeg: -74.07, elevationM: 2640 }
  expect(at('2026-10-06T09:00Z')).toEqual([])
  expect(at('2026-10-06T09:30Z')).toEqual([])
  expect(at('2026-10-06T09:00Z', bogota)[0]!.metrics!.separationDeg).toBeCloseTo(0.544, 2)
  const [clear] = at('2026-10-06T11:00Z')
  expect(clear!.key).toBe('Moon-Jupiter')
  expect(clear!.metrics!.separationDeg).toBeCloseTo(1.078, 2)
})

it('rates a tight pair above a wider trio and keeps the pair when Mercury sinks', () => {
  const candidates = at('2026-06-10T02:00Z')
  const pair = candidates.find((c) => c.key === 'Venus-Jupiter')!
  const trio = candidates.find((c) => c.key === 'Mercury-Venus-Jupiter')!
  expect(pair.metrics!.separationDeg).toBeCloseTo(1.626, 2)
  expect(trio.metrics!.separationDeg).toBeCloseTo(13.288, 2)
  expect(pair.quality).toBeGreaterThan(trio.quality)
  expect(at('2026-06-10T02:30Z').map((c) => c.key)).toEqual([pair.key])
})

it('favors a conspicuously closer Mars and Jupiter once both are comfortably visible', () => {
  const [pair] = generateOpportunities({
    ...chicago,
    horizon: 'upcoming',
    family: 'planets',
    utcMs: Date.parse('2026-11-01T02:00Z'),
  }).items
  expect(pair!.key).toBe('Mars-Jupiter')
  expect(new Date(pair!.utcMs).toISOString().slice(0, 10)).toBe('2026-11-16')
  expect(pair!.metrics!.separationDeg).toBeCloseTo(1.2, 2)
  const encounter = (utc: string) => at(utc).find((c) => c.key === 'Mars-Jupiter')!
  const wider = encounter('2026-11-20T11:08Z')
  expect(wider.metrics!.minContrastMag).toBeGreaterThan(pair!.metrics!.minContrastMag!)
  expect(wider.quality).toBeLessThan(pair!.quality)

  // A low pair and one in brightening twilight still lose to a clear wider view.
  for (const time of ['2026-11-16T07:00Z', '2026-11-16T12:10Z']) {
    const marginal = encounter(time)
    expect(marginal.metrics!.separationDeg).toBeLessThan(wider.metrics!.separationDeg!)
    expect(marginal.quality).toBeLessThan(wider.quality)
  }
})

it('requires both contrast and altitude on the weaker sightline in twilight', () => {
  expect(at('2026-06-23T02:00Z')).toEqual([])
  const [pair] = at('2026-06-23T02:02Z')
  expect(pair!.key).toBe('Mercury-Jupiter')
  expect(pair!.metrics!.minContrastMag).toBeCloseTo(0.55, 2)
  expect(at('2026-06-23T02:04Z')).toEqual([])
})

it('follows the short arc across north and skips blended points in every group', () => {
  const sample = sampleAt(chicago.site, Date.parse('2026-12-14T08:00Z'))
  const planet = (index: number, azimuthDeg: number) => ({
    ...sample.planets[index]!,
    azimuthDeg,
    altitudeDeg: 60,
  })
  const planets = [planet(1, 359), planet(3, 1)]
  const [pair] = planetCandidates({ ...sample, planets })
  expect(pair!.metrics!.separationDeg).toBeCloseTo(1, 3)
  expect(pair!.cue).toContain('right of Venus')
  // At 60° altitude these offsets span approximately 0.15° and 0.38°.
  const close = (azimuth: number) =>
    planetCandidates({ ...sample, planets: [planet(1, 0), planet(3, azimuth)] })[0]!
  expect(close(0.3).quality).toEqual(close(0.75).quality)
  expect(planetCandidates({ ...sample, planets: [...planets, planet(2, 1.1)] })).toEqual([])
})
