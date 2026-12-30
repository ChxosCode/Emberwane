import { expect, it } from 'vitest'
import catalog from '../assets/catalog-hyg41.csv?raw'
import { enuToHorizontal, wrapDegrees } from '../astronomy/frames'
import { createIdentities } from '../astronomy/identities'
import { equatorialToHorizontal } from '../astronomy/observation'
import { separation, skyProjection } from '../observer/celestialGeometry'
import { streamSky } from '../observer/entries'
import { parseCatalog } from '../renderer/catalog'
import { geminidShower, perseidShower } from '../simulation/showers'
import { environment } from '../simulation/visibility/environment'
import { frameOpportunity } from './framing'
import { naturalLight, sampleAt } from './sample'
import { meteorCandidates, milkyWayCandidates, stellarCandidates } from './subjects'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const atacama = { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 }
const at = (utc: string, site = chicago) => sampleAt(site, Date.parse(utc))

it('matches every stellar anchor to its catalog identity and fits the whole pattern on a phone', () => {
  const ids = createIdentities(parseCatalog(catalog))
  const groups = {
    'great-square': [113963, 113881, 677, 1067],
    'summer-triangle': [91262, 102098, 97649],
    'winter-triangle': [32349, 27989, 37279],
    'orion-belt': [25930, 26311, 26727],
    'dipper-bowl': [54061, 53910, 58001, 59774],
    'southern-cross': [61084, 60718, 62434, 59747],
  }
  const seen = new Set<string>()
  for (const sample of [
    at('2026-08-13T08:18Z'),
    at('2026-12-14T08:00Z'),
    at('2026-07-14T00:00Z', atacama),
  ]) {
    for (const pattern of stellarCandidates(sample)) {
      const hips = groups[pattern.key as keyof typeof groups]
      expect(pattern.targets).toEqual(
        hips.map((hip) => {
          const star = ids.byHip.get(hip)!
          return {
            name: star.name,
            magnitude: star.magnitude,
            ...equatorialToHorizontal(star, sample.sky.eciToEnu),
          }
        }),
      )
      const view = frameOpportunity(pattern, { width: 390, height: 844 })!
      for (const target of pattern.targets) {
        const { x, y } = skyProjection(view, target, 390 / 844)!
        expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(1)
      }
      expect(pattern.metrics!.minAltitudeDeg).toBeGreaterThanOrEqual(15)
      expect(pattern.metrics!.minContrastMag).toBeGreaterThanOrEqual(1)
      seen.add(pattern.key)
    }
  }
  expect(seen).toEqual(new Set(Object.keys(groups)))
})

it('drops a whole pattern if only its faintest corner lacks contrast', () => {
  const sample = at('2026-08-13T08:18Z')
  const light = environment(sample.sky, { ...naturalLight, limit: 3.7 })
  expect(stellarCandidates(sample).map((c) => c.key)).toContain('great-square')
  expect(stellarCandidates({ ...sample, light }).map((c) => c.key)).toEqual(['summer-triangle'])
})

it('requires a dark sky in the direction of the Galactic center', () => {
  const dark = at('2026-07-14T00:00Z', atacama)
  const [core] = milkyWayCandidates(dark)
  expect(core!.targets).toEqual([
    { name: 'Galactic center', ...enuToHorizontal(dark.sky.galacticToEnu[0]) },
  ])
  expect(core!.metrics!.skyMag).toBeCloseTo(21.51, 2)
  const full = at('2026-07-29T00:00Z', atacama)
  expect(enuToHorizontal(full.sky.galacticToEnu[0]).altitudeDeg).toBeGreaterThan(60)
  expect(full.moon.fraction).toBeGreaterThan(0.99)
  expect(milkyWayCandidates(full)).toEqual([])
  expect(milkyWayCandidates(at('2026-12-14T08:00Z'))).toEqual([])
})

it.each([
  ['2026-08-13T08:18Z', perseidShower, 0.959],
  ['2026-12-14T08:00Z', geminidShower, 0.991],
] as const)(
  'uses the active physical radiant on %s and points well away from it',
  (utc, shower, activity) => {
    const sample = at(utc)
    const radiant = streamSky(sample.sky, shower).radiant!
    const [watch] = meteorCandidates(sample)
    expect(watch!.key).toBe(shower.id)
    expect(watch!.metrics!.activity).toBeCloseTo(activity, 3)
    expect(watch!.metrics!.radiantAltitudeDeg).toBeCloseTo(radiant.altitudeDeg, 8)
    const offset = separation(watch!.targets[0]!, radiant)
    expect(offset).toBeGreaterThan(40)
    expect(offset).toBeLessThan(75)
    expect(watch!.metrics!.radiantOffsetDeg).toBeCloseTo(offset, 8)
    expect(watch!.cue).toContain('Quiet stretches')
  },
)

it('favors the darker watch area and discounts moonlit skies', () => {
  const sample = at('2024-12-14T08:06Z')
  const [watch] = meteorCandidates(sample)
  const { altitudeDeg, azimuthDeg } = watch!.targets[0]!
  const opposite = { altitudeDeg, azimuthDeg: wrapDegrees(azimuthDeg + 180) }
  expect(watch!.metrics!.skyMag).toBeGreaterThan(sample.light.clearSample(opposite).skyMag)
  const light = environment(sample.sky, { ...naturalLight, moonlight: false })
  expect(meteorCandidates({ ...sample, light })[0]!.quality).toBeGreaterThan(watch!.quality)
})

it('excludes quiet dates, weak activity, low radiants and daylight', () => {
  expect(meteorCandidates(at('2026-04-15T05:00Z'))).toEqual([])
  expect(meteorCandidates(at('2026-12-05T08:00Z'))).toEqual([])
  expect(meteorCandidates(at('2026-08-13T08:18Z', atacama))).toEqual([])
  const day = at('2026-12-14T18:00Z')
  expect(meteorCandidates(day)).toEqual([])
  expect(stellarCandidates(day)).toEqual([])
  expect(milkyWayCandidates(day)).toEqual([])
})
