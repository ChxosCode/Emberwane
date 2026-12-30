import { expect, it } from 'vitest'
import { chicago } from '../exploration/places'
import { terrainFromAlpha } from '../landscapes/obstruction'
import { band } from '../landscapes/projection'
import { auroraScience, referenceAurora } from '../simulation/aurora/config'
import { cloudField, defaultClouds } from '../simulation/clouds/config'
import { planetCandidates } from './planets'
import { naturalLight, sampleAt } from './sample'
import { meteorCandidates, milkyWayCandidates } from './subjects'
import type { Candidate, DiscoveryRequest, Sample } from './types'
import { assessConditions } from './visibility'

const at = (utc: string) => sampleAt(chicago.site, Date.parse(utc))
const evening = at('2026-05-19T02:00Z')
const pair = planetCandidates(evening)[0]!
const night = at('2026-08-13T08:18Z')
const perseids = meteorCandidates(night)[0]!
const july = at('2026-07-14T05:00Z')
const core = milkyWayCandidates(july)[0]!

function assess(item: Candidate, sample: Sample, settings: Partial<DiscoveryRequest> = {}) {
  return assessConditions(item, sample, {
    place: chicago.place,
    site: sample.sky.site,
    utcMs: sample.sky.utcMs,
    horizon: 'night',
    ...settings,
  })
}

it('resolves the horizon per target and marks an absent terrain mask as unknown', () => {
  expect(assess(pair, evening)).toEqual({ visibility: 'clear', warnings: [] })
  const landscapeId = 'mountain-valley'
  expect(assess(pair, evening, { landscapeId }).visibility).toBe('limited')
  // A 17.5° ridge hides Venus but leaves the crescent clear.
  const terrain = terrainFromAlpha(1, 1, Uint8Array.of(255), band(-5, 17.5))
  const result = assess(pair, evening, { landscapeId, terrain })
  expect(result.visibility).toBe('blocked')
  expect(result.warnings).toEqual([expect.stringContaining('Venus')])
  const moon = { ...pair, family: 'moonlight' as const, targets: [pair.targets[0]!] }
  const ridge = terrainFromAlpha(1, 1, Uint8Array.of(255), band(-5, 18))
  expect(assess(moon, evening, { terrain: ridge }).visibility).toBe('limited')
})

it('checks only the layers required to see the composition', () => {
  const layers = { planets: false, meteors: false, milkyWay: false }
  expect(assess(pair, evening, { layers }).visibility).toBe('blocked')
  expect(assess(core, july, { layers }).visibility).toBe('blocked')
  expect(assess(perseids, night, { layers }).visibility).toBe('blocked')
  const conditions = { ...naturalLight, moonlight: false, sunlight: false }
  expect(assess(pair, evening, { conditions }).visibility).toBe('blocked')
  expect(assess(perseids, night, { conditions }).visibility).toBe('clear')
  for (const family of ['twilight', 'geography'] as const) {
    const glow = {
      ...pair,
      family,
      targets: [{ name: 'Twilight', azimuthDeg: 270, altitudeDeg: 10 }],
    }
    expect(assess(glow, evening, { layers }).visibility).toBe('clear')
    expect(assess(glow, evening, { conditions }).visibility).toBe('blocked')
  }
})

it('distinguishes a cloud gap from a veiled or opaque disk using the configured weather', () => {
  const field = cloudField(defaultClouds('heavy'), evening.sky.utcMs, chicago.site.elevationM)
  function covered(depth: number) {
    const weather = { ...field, low: { ...field.low, coverage: 100, depth } }
    return assess(pair, evening, { conditions: { ...naturalLight, weather } })
  }
  expect(covered(0).visibility).toBe('clear')
  const veil = covered(0.1)
  expect(veil.visibility).toBe('limited')
  expect(veil.warnings.join(' ')).toContain('Moon')
  const thick = covered(100)
  expect(thick.visibility).toBe('blocked')
  expect(thick.warnings.join(' ')).toContain('Venus')
})

it('uses the modeled background for diffuse fields and the display threshold for bright points', () => {
  const conditions = { ...naturalLight, skyMag: 17, limit: -5, sensitivity: -2 }
  expect(assess(pair, evening, { conditions }).visibility).toBe('clear')
  expect(assess(core, july, { conditions }).visibility).toBe('blocked')
  const shower = assess(perseids, night, { conditions })
  expect(shower.visibility).toBe('limited')
  expect(shower.warnings.join(' ')).toContain('Light pollution')
  expect(assess(perseids, night).visibility).toBe('clear')
})

it('warns about excess atmospheric loss in low sightlines', () => {
  const conditions = { ...naturalLight, extinction: 0.45 }
  expect(assess(core, july).visibility).toBe('clear')
  expect(assess(core, july, { conditions }).warnings.join(' ')).toContain('Haze')
  const dusk = at('2026-06-23T02:02Z')
  const planets = planetCandidates(dusk)[0]!
  expect(assess(planets, dusk).visibility).toBe('clear')
  expect(assess(planets, dusk, { conditions }).warnings.join(' ')).toContain('Haze')
})

it('evaluates auroral light along the proposed dark-sky direction', () => {
  const alaska = { latitudeDeg: 61, longitudeDeg: -148, elevationM: 100 }
  const sample = sampleAt(alaska, Date.UTC(2026, 11, 14, 10, 0, 8))
  const aurora = auroraScience({ ...referenceAurora(), enabled: true })!
  const conditions = { ...naturalLight, aurora }
  const result = (azimuthDeg: number) =>
    assess(
      {
        ...core,
        family: 'dark',
        targets: [{ name: 'Dark sky', azimuthDeg, altitudeDeg: 42 }],
      },
      sample,
      { conditions },
    )
  expect(result(44).warnings.join(' ')).toContain('aurora')
  expect(result(180).visibility).toBe('clear')
})
