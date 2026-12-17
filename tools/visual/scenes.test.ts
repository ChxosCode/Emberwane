import { describe, expect, it } from 'vitest'
import { exampleObservation, exampleView } from '../../src/observer/examples'
import { ENTRY_SEED } from '../../src/observer/entries'
import { flightObserver } from '../../src/simulation/flights/observer'
import { createFlightQuery } from '../../src/simulation/flights/region'
import { assessFlight, environmentAtPeak } from '../../src/simulation/visibility/sightings'
import { defaultConditions } from '../../src/simulation/visibility/environment'
import { frames, scenes, landscapeScenes } from './scenes'

const get = (id: string) => scenes.find((s) => s.id === id)!
const { site, epochUtcMs } = exampleObservation('watch')
const query = createFlightQuery(site, ENTRY_SEED)
const observer = flightObserver(site)

describe('7A.1 visual reference scenes', () => {
  it('preserves the two proof cameras and adds daylight checks for each site', () => {
    expect(landscapeScenes.slice(0, 4)).toEqual(['V11', 'V12', 'V13', 'V15'].map(get))
    const [prairie, valley] = landscapeScenes.slice(4)
    expect(frames(prairie!)[0]?.prairie).toBe(true)
    expect(frames(valley!)[0]?.prairie).toBe(false)
    expect(prairie!.epoch).toBe(valley!.epoch)
    expect(valley!.view).toEqual(get('V13').view)
  })
  it('preserves one unambiguous primary image per scene and unique frame keys', () => {
    expect(scenes.map((s) => s.id)).toEqual(
      Array.from({ length: 15 }, (_, i) => 'V' + String(i + 1).padStart(2, '0')),
    )
    const keys = scenes.flatMap(frames).map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const s of scenes) {
      expect(keys).toContain(s.id)
      if (s.inspection)
        expect(Date.parse(s.epoch)).toBe(exampleObservation(s.inspection).epochUtcMs)
    }
    expect(scenes.filter((s) => s.movie).map((s) => s.id)).toEqual(['V02', 'V04', 'V08'])
  })
  it('samples the default opening from before first light through the short wake', () => {
    const scene = get('V02')
    const peak = Date.parse(scene.epoch)
    const flight = query(peak, peak).find((f) => f.entry.id === scene.entry)!
    const samples = frames(scene).map((f) => peak + f.offsetMs)
    expect(scene.view).toEqual(exampleView)
    expect(peak - epochUtcMs).toBe(7462)
    expect(samples).toHaveLength(14)
    expect(samples[0]).toBeLessThan(flight.onsetMs)
    expect(samples.at(-1)).toBeGreaterThan(flight.endMs + 180)
    expect(get('V01')).toMatchObject({ epoch: scene.epoch, view: scene.view })
  })
  it('locks the brightness and speed of the six Empirical benchmarks to the seeded stream', () => {
    for (const [id, expectedMag, speed] of [
      ['V02', 0.824, 13.424],
      ['V03', 4.485, 12.934],
      ['V04', -0.223, 15.746],
      ['V05', 4.413, 0.942],
      ['V06', 1.716, 10.396],
      ['V07', -0.924, null],
    ] as const) {
      const s = get(id)
      const t = Date.parse(s.epoch)
      const flight = query(t, t).find((f) => f.entry.id === s.entry)!
      expect(flight.entry.massMg).toBeGreaterThanOrEqual(0.2)
      const reading = assessFlight(
        flight,
        observer,
        environmentAtPeak(flight, site, defaultConditions),
      )
      expect(reading.receivedMag).toBeCloseTo(expectedMag, 2)
      expect(Math.abs(reading.bestMs - t)).toBeLessThan(10)
      if (speed !== null) expect(observer.measure(flight, t).angularDegS).toBeCloseTo(speed, 1)
    }
  })
  it('varies a single condition in each paired control', () => {
    for (const id of ['V06', 'V07']) {
      const [first, second] = frames(get(id))
      expect(second).toEqual({
        ...first,
        ...(id === 'V06'
          ? { key: 'V06-no-moonlight', moonlight: false }
          : { key: 'V07-obscured', prairie: false }),
      })
    }
    expect(frames(get('V13')).map((f) => f.view.azimuth)).toEqual([120, 0, 240])
    expect(get('V15')).toMatchObject({
      entry: get('V08').entry,
      anchor: 'peak',
      inspection: 'fireball',
      offsets: get('V08').offsets,
    })
    expect(get('V11').view).toEqual(get('V12').view)
  })
})
