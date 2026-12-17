import { expect, describe, it } from 'vitest'
import { observeAt } from '../astronomy/observation'
import { createEntryView, directionOf, ENTRY_SEED, streamSky } from './entries'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { numericalOnlyShower, testShower, testSite, testEpoch } from '../simulation/showers/fixture'
import { separation } from './celestialGeometry'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8)
const sun = observeAt({ epochUtcMs: start, site }, 0).solarLongitudeJ2000Deg

describe('scientific entry map', () => {
  it('bounds a partial local minute without moving its grid or keeping stale candidates', () => {
    const epoch = start + 26000
    const view = createEntryView(site, epoch, ENTRY_SEED)
    const full = view(epoch - 1, sun, 0.2, epoch - 60000)
    expect(full.timeline.length).toBeGreaterThan(2)
    const marker = full.timeline.at(-2)!
    const partial = view(epoch - 1, sun, 0.2, marker.utcMs)
    expect(partial.timeline).toEqual(full.timeline.slice(-2))
    expect(partial.startMs).toBe(epoch - 60000)
    expect(partial.recent.every((e) => e.utcMs >= marker.utcMs)).toBe(true)
    expect(partial.brightest?.utcMs).toBeGreaterThanOrEqual(marker.utcMs)
    expect(view(epoch, sun, 0.2).startMs).toBe(epoch)
    expect(view(epoch + 60000, sun, 0.2).startMs).toBe(epoch + 60000)
  })

  it('separates the calendar, primary stream and individual population radiant', () => {
    const observation = { site: testSite, epochUtcMs: testEpoch }
    const sky = observeAt(observation, 0, testShower)
    const primary = streamSky(sky)
    expect(primary.radiant).toEqual(streamSky(sky, testShower, 'core').radiant)
    expect(separation(primary.radiant!, sky.radiant!)).toBeGreaterThan(1)
    for (const id of ['slow', 'fast']) {
      const other = streamSky(sky, testShower, id)
      expect(separation(primary.radiant!, other.radiant!)).toBeGreaterThan(10)
    }
    expect(() => streamSky(sky, testShower, 'unknown')).toThrow('Unknown radiant population')
    const { calendar, ...guide } = testShower.guide
    expect(calendar).toBeDefined()
    const noGuide = observeAt(observation, 0, { ...testShower, guide })
    expect(noGuide.radiant).toBeNull()
    expect(streamSky(noGuide).radiant).toEqual(primary.radiant)
    expect(streamSky(observeAt(observation, 30 * 86400, testShower)).radiant).toBeNull()
  })

  it('keeps physical activity independent of the mass filter and avoids unavailable ranking', () => {
    const query = createEntryView(testSite, testEpoch, ENTRY_SEED, true, numericalOnlyShower)
    const sample = query(testEpoch, 0, 1)
    expect(sample.timeline.length).toBeGreaterThan(0)
    expect(sample.timeline.every((e) => e.showerId === testShower.id)).toBe(true)
    expect(sample.brightest).toBeUndefined()
    const narrowed = query(testEpoch, 0, 50)
    expect(narrowed.flux).toBeLessThan(sample.flux)
    expect(narrowed.activity).toEqual(sample.activity)
    expect(narrowed.speed).not.toEqual(sample.speed)
  })
  it('preserves physical IDs across time jumps, map epochs, thresholds and marker history', () => {
    const sample = createEntryView(site, start, ENTRY_SEED)
    const reference = createArrivals(ENTRY_SEED)
    const region = entryRegion(site, 150)
    const original = sample(start, sun, 0.2)
    expect(original.timeline).toEqual(reference.between(start, start + 60000, region))
    expect(original.recent).toEqual(reference.recent(start, 12000, region))
    const filtered = sample(start, sun, 1)
    expect(filtered.timeline).toEqual(original.timeline.filter((e) => e.massMg >= 1))
    expect(filtered.flux).toBeLessThan(original.flux)
    for (const t of [start + 86400000, start + 60001, start + 59999, start + 60000, start]) {
      const now = sample(t, sun, 0.2)
      expect(now.recent).toEqual(reference.recent(t, 12000, region))
      const shifted = createEntryView(site, t - 34567, ENTRY_SEED)
      expect(shifted(t, sun, 0.2).recent).toEqual(now.recent)
    }
    expect(sample(start, sun, 0.2)).toEqual(original)
    const entry = original.timeline[0]!
    const secondSite = { ...site, latitudeDeg: 42.8 }
    expect(directionOf(entry, site)).not.toEqual(directionOf(entry, secondSite))
  })
  it('keeps the calendar guide separate and returns no stream outside the season', () => {
    const settings = { site, epochUtcMs: start }
    const guide = observeAt(settings, 0)
    const stream = streamSky(guide)
    expect(stream.geminids?.azimuthDeg).toBeCloseTo(187.7, 1)
    expect(guide.geminids?.azimuthDeg).toBeCloseTo(196.8, 1)
    const june = observeAt(settings, 180 * 86400)
    expect(streamSky(june).geminids).toBeNull()
    const inactive = createEntryView(site, start, ENTRY_SEED)(
      june.utcMs,
      june.solarLongitudeJ2000Deg,
      0.2,
    )
    expect(inactive).toMatchObject({ timeline: [], recent: [], speed: null, flux: 0, activity: 0 })
  })
})
