import { describe, expect, it, vi } from 'vitest'
import { eventById, secondAfter } from '../../astronomy/lunarCatalog'
import { localCircumstances } from '../../astronomy/lunarVisibility'
import { chicago } from '../../exploration/places'
import { lunarTile, textureFor } from './lunarTile'
import {
  aboveHorizon,
  hiddenParts,
  instantLabel,
  localDuration,
  nightTrack,
  photoMoments,
  stageList,
} from './timing'

const ny = { latitudeDeg: 40.7128, longitudeDeg: -74.006, elevationM: 10 }
const honolulu = { latitudeDeg: 21.307, longitudeDeg: -157.858, elevationM: 5 }
const tokyo = { latitudeDeg: 35.68, longitudeDeg: 139.7, elevationM: 30 }
const { site } = chicago
function study(id: string, at = site) {
  const event = eventById(id)!
  return { event, ...localCircumstances(event, at) }
}

describe('Clock Tile', () => {
  it('keeps geometric phase shortcuts independent of the photographic display', () => {
    const eclipse = study('2025-03-14')
    const shots = photoMoments(eclipse, eclipse.event.peak)
    expect(shots.map((s) => s.label)).toEqual(['Entering', 'Totality', 'Peak', 'Return', 'Leaving'])
    expect(shots[1]!.utc).toBe(Date.parse('2025-03-14T06:26:04Z'))
    expect(shots[2]!.utc).toBe(Date.parse('2025-03-14T06:58:48Z'))
    expect(shots[3]!.utc).toBe(Date.parse('2025-03-14T07:31:32Z'))
    expect(localDuration(eclipse)).toBe('Totality · 65 min 28 s')
    expect(hiddenParts(eclipse)).toEqual([])
    expect(aboveHorizon(eclipse, site, secondAfter(eclipse.event.p4))).toBe(true)
    const night = nightTrack(eclipse, site, 'America/Chicago', eclipse.event.peak)
    expect(night.ticks).toEqual(['12:00', '18:00', '00:00', '06:00', '12:00'])
    expect(night.startUtcMs).toBe(Date.parse('2025-03-13T17:00:00Z'))
    expect(night.endUtcMs).toBe(Date.parse('2025-03-14T17:00:00Z'))
  })
  it('keeps distinct buttons even for a total phase shorter than five minutes', () => {
    const eclipse = study('2015-04-04', honolulu)
    const shots = photoMoments(eclipse, eclipse.event.peak)
    const timestamps = shots.map((s) => s.utc)
    expect(new Set(timestamps).size).toBe(5)
    expect(timestamps).toEqual([...timestamps].sort((a, b) => a - b))
    expect(shots[3]!.utc - shots[1]!.utc).toBe(292000)
    expect(localDuration(eclipse)).toBe('Totality · 4 min 52 s')
  })
  it('keeps a useful local opening, marks moonset and still lists the hidden global peak', () => {
    const eclipse = study('2026-03-03', ny)
    const best = Date.parse('2026-03-03T11:11:00Z')
    const shots = photoMoments(eclipse, best)
    expect(shots.some((s) => s.utc === best && s.label === 'Best here')).toBe(true)
    const set = Date.parse('2026-03-03T11:24:10Z')
    expect(shots.at(-1)).toEqual({ utc: set, label: 'Moonset', edge: 'set' })
    expect(aboveHorizon(eclipse, ny, set - 1000)).toBe(true)
    expect(aboveHorizon(eclipse, ny, set)).toBe(false)
    expect(hiddenParts(eclipse)).toEqual([
      { startUtcMs: set, endUtcMs: secondAfter(eclipse.event.p4) },
    ])
    expect(localDuration(eclipse)).toBe('Visible totality · 19 min 34 s')
    expect(stageList(eclipse).find((s) => s.name === 'Greatest eclipse')!.utc).toBeGreaterThan(set)
  })
  it('provides a complete timeline even if the entire eclipse is below the horizon', () => {
    const eclipse = study('2025-09-07')
    expect(hiddenParts(eclipse)).toEqual([
      { startUtcMs: secondAfter(eclipse.event.p1), endUtcMs: secondAfter(eclipse.event.p4) },
    ])
    expect(localDuration(eclipse)).toBe('Totality below horizon')
    expect(
      photoMoments(eclipse, eclipse.event.peak).every((s) => !aboveHorizon(eclipse, site, s.utc)),
    ).toBe(true)
  })
  it('preserves contact dates on opposite sides of a civil year boundary', () => {
    const eclipse = study('2028-12-31', tokyo)
    const moments = stageList(eclipse)
    expect(instantLabel(moments[0]!.utc, 'Asia/Tokyo')).toContain('31 Dec 2028')
    expect(instantLabel(moments.at(-1)!.utc, 'Asia/Tokyo')).toContain('1 Jan 2029')
  })
  it('chooses only relevant moments for partial and penumbral eclipses', () => {
    const partial = study('2026-08-28'),
      penumbral = study('2024-03-25')
    expect(photoMoments(partial, partial.event.peak).map((s) => s.label)).toEqual([
      'Entering',
      'Deeper',
      'Peak',
      'Leaving',
      'Brighter',
    ])
    expect(photoMoments(penumbral, penumbral.event.peak).map((s) => s.label)).toEqual([
      'Start',
      'Peak',
      'End',
    ])
  })
  it('preserves both openings when the lunar center passes beneath the horizon briefly', () => {
    const eclipse = study('2025-03-14')
    const { startUtcMs, endUtcMs } = eclipse.intervals[0]!
    const e = {
      ...eclipse,
      intervals: [
        { startUtcMs, endUtcMs: startUtcMs + 4000 },
        { startUtcMs: endUtcMs - 5000, endUtcMs },
      ],
    }
    expect(hiddenParts(e)).toEqual([{ startUtcMs: startUtcMs + 4000, endUtcMs: endUtcMs - 5000 }])
  })
  it('renders a warm disk at totality with a stable fallback if canvas texture reading fails', () => {
    const event = study('2025-03-14').event
    const source = {} as HTMLImageElement
    const read = vi.fn(() => {
      throw new Error('Readback failed')
    })
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => ({ drawImage: vi.fn(), getImageData: read }) }),
    })
    try {
      expect(textureFor(source)).toBe(null)
      expect(textureFor(source)).toBe(null)
      expect(read).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
    const peak = lunarTile(site, event.peak, 32, null)
    const ordinary = lunarTile(site, event.p1 - 300000, 32, null)
    const center = (16 * 32 + 16) * 4
    expect(peak[3]).toBe(0)
    expect(peak[center + 3]).toBe(255)
    expect(peak[center]!).toBeGreaterThan(peak[center + 2]! * 2)
    expect(peak[center]!).toBeLessThan(ordinary[center]!)
    expect(lunarTile(site, event.peak, 32, null)).toEqual(peak)
    expect(lunarTile(ny, study('2026-03-03').event.peak, 32, null).some(Boolean)).toBe(false)
  })
})
