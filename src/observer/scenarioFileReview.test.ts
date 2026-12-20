import { expect, it } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { scenarioFileReview } from './scenarioFileReview'

it('discloses the site at file precision and assesses the signed opening, not the start', () => {
  const guide = guideScenario('watchPerseids')
  const site = { latitudeDeg: -45.123456789, longitudeDeg: -87.62981234, elevationM: -40.125 }
  const result = scenarioFileReview({
    ...guide,
    sky: { ...guide.sky, site, epochUtcMs: Date.UTC(2026, 7, 14) },
    opening: { ...guide.opening, time: { kind: 'relative', offsetMs: -6 * 3600000 + 125.25 } },
  })
  expect(result).toMatchObject({
    latitude: '45.123456789° S',
    longitude: '87.62981234° W',
    elevation: '-40.125 m',
    start: '14 Aug 2026 · 00:00:00 UTC',
    opening: '13 Aug 2026 · 18:00:00.125 UTC',
    warnings: ['Daylight', 'Radiant below horizon'],
  })
})

it('distinguishes numerical fast playback from hidden layers and forced night', () => {
  const guide = guideScenario()
  const opening = {
    ...guide.opening,
    time: { kind: 'absolute' as const, utcMs: Date.UTC(2026, 11, 14, 18) + 0.5 },
    rate: 10,
    autoplay: true,
  }
  const empirical = scenarioFileReview({ ...guide, opening })
  expect(empirical.fast).toBe(false)
  expect(empirical.warnings).toContain('Daylight')
  const sky = { ...guide.sky, model: 'thermal' as const }
  expect(scenarioFileReview({ ...guide, opening, sky }).fast).toBe(true)
  const hidden = scenarioFileReview({
    opening,
    sky: { ...sky, conditions: { ...sky.conditions, sunlight: false } },
    presentation: { ...guide.presentation, entries: true, flights: false },
  })
  expect(hidden.fast).toBe(false)
  expect(hidden.warnings).toContain('Entry markers only')
  expect(hidden.warnings).not.toContain('Daylight')
})

it('keeps the opening available outside the dates covered by the preview', () => {
  const guide = guideScenario()
  const result = scenarioFileReview({
    ...guide,
    opening: { ...guide.opening, time: { kind: 'absolute', utcMs: Date.UTC(2101, 0, 1) + 1.25 } },
  })
  expect(result.opening).toBe('2101-01-01 00:00:00.001 UTC')
  expect(result.warnings).toEqual(['Viewing conditions unavailable for this date'])
})
