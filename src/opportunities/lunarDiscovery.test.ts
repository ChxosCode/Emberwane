import { expect, it } from 'vitest'
import { lunarAt } from '../astronomy/lunar'
import { eventById, secondAfter } from '../astronomy/lunarCatalog'
import { eclipseAt } from '../astronomy/lunarEclipse'
import { localCircumstances } from '../astronomy/lunarVisibility'
import { observeAt } from '../astronomy/observation'
import { afterLastUtcMs } from '../astronomy/time'
import { civil } from '../exploration/civil'
import { chicago, destinations } from '../exploration/places'
import { cloudField, defaultClouds } from '../simulation/clouds/config'
import { defaultConditions } from '../simulation/visibility/environment'
import { atEclipseTime } from './eclipseOpening'
import { generateOpportunities } from './generate'
import { naturalLight } from './sample'
import type { DiscoveryRequest, EclipseQuery } from './types'

const chicagoNight: DiscoveryRequest = {
  ...chicago,
  utcMs: Date.parse('2025-03-14T05:30Z'),
  horizon: 'night',
  conditions: naturalLight,
}
const query = (eclipse: EclipseQuery, other: Partial<DiscoveryRequest> = {}) =>
  generateOpportunities({ ...chicagoNight, ...other, eclipse }).items
const findAt = (text: string, utcMs: number, site = chicago) =>
  query({ mode: 'search', query: text }, { ...site, utcMs })

it('reaches every catalog event through UTC-year browsing, including locally hidden dates', () => {
  const catalog = Array.from({ length: 201 }, (_, i) =>
    query({ mode: 'year', year: 1900 + i }),
  ).flat()
  expect(new Set(catalog.map((x) => x.eclipse?.event.id)).size).toBe(459)
  expect(catalog.filter((x) => x.eclipse?.event.kind === 'total')).toHaveLength(166)
  expect(catalog.filter((x) => x.eclipse?.event.kind === 'partial')).toHaveLength(122)
  expect(catalog.filter((x) => x.eclipse?.event.kind === 'penumbral')).toHaveLength(171)
  for (const item of catalog) {
    expect(eclipseAt(item.utcMs).phase).not.toBe('clear')
    if (item.playback) {
      expect(item.playback.startUtcMs).toBeLessThanOrEqual(item.utcMs)
      expect(item.playback.endUtcMs).toBeGreaterThan(item.utcMs)
      expect(item.targets[0]!.altitudeDeg).toBeGreaterThanOrEqual(0)
    } else {
      expect(item.eclipse!.intervals).toEqual([])
      expect(item.visibility).toBe('blocked')
    }
  }
  expect(query({ mode: 'year', year: 1899 })).toEqual([])
  expect(query({ mode: 'local' }, { utcMs: afterLastUtcMs - 1 })).toEqual([])
})
it('finds the same celestial event by local date and UTC across midnight and New Year', () => {
  const tokyo = destinations.find((x) => x.place.name === 'Tokyo')!
  const find = (text: string) => query({ mode: 'search', query: text }, tokyo)
  const local = find('Tokyo eclipse 1 January 2029')[0]!
  expect(local.eclipse!.event.id).toBe('2028-12-31')
  expect(civil(local.utcMs, local.place.zone).date).toBe('2029-01-01')
  expect(find('2028-12-31 lunar eclipse')[0]!.id).toBe(local.id)
  expect(find('2028 eclipse Dec 31')[0]!.id).toBe(local.id)
  expect(find('March 3 2025 total eclipse')).toEqual([])
  expect(find('blood moon March 2025')[0]?.eclipse?.event.kind).toBe('total')
  expect(find('partial lunar eclipse 2028').map((x) => x.eclipse?.event.kind)).toEqual([
    'partial',
    'partial',
  ])
  expect(find('lunar eclipse 2029-01-01')[0]?.key).toBe('2028-12-31')
  expect(query({ mode: 'search', query: 'next eclipse' })).toHaveLength(1)
})
it('searches for a view of totality from Tokyo while keeping a dated eclipse with only outer shading', () => {
  const tokyo = destinations.find((x) => x.place.name === 'Tokyo')!
  const date = Date.UTC(2025, 0, 1)
  const next = findAt('next eclipse', date, tokyo)[0]!
  expect(next.key).toBe('2025-03-14')
  expect(eclipseAt(next.utcMs).phase).toBe('penumbral')
  for (const term of ['next blood moon', 'next total lunar eclipse', 'next bloodmoon']) {
    const [view, more] = findAt(term, date, tokyo)
    expect(more).toBeUndefined()
    expect(view!.key).toBe('2025-09-07')
    expect(eclipseAt(view!.utcMs).phase).toBe('total')
  }
  const dated = findAt('March 2025 total eclipse', date, tokyo)[0]!
  expect(dated.key).toBe(next.key)
  expect(dated.warnings).toContain('Totality is below the horizon at this location.')
  expect(
    findAt('total eclipses in 2025', date, tokyo)
      .filter((x) => x.origin === 'local')
      .map((x) => x.key),
  ).toEqual(['2025-03-14', '2025-09-07'])
})
it('uses the remaining totality after peak, then skips that event from the first partial second', () => {
  const event = eventById('2025-03-14')!
  const end = secondAfter(event.u3!)
  for (const at of [Math.ceil(event.peak) + 10000, end - 1000]) {
    const item = findAt('next total eclipse', at)[0]!
    expect(item.key).toBe(event.id)
    expect(item.utcMs).toBeGreaterThanOrEqual(at)
    expect(item.utcMs).toBeLessThan(end)
    expect(eclipseAt(item.utcMs).phase).toBe('total')
    expect(item.playback!.startUtcMs).toBeLessThan(event.u2!)
  }
  expect(findAt('next eclipse', end)[0]!.key).toBe(event.id)
  expect(findAt('next blood moon', end)[0]!.key).toBe('2026-03-03')
  // Chicago has seen its full totality, with the Moon still above the horizon.
  const after = Date.UTC(2026, 2, 3, 12, 15)
  expect(findAt('next eclipse', after)[0]!.key).toBe('2026-03-03')
  expect(findAt('next blood moon', after)[0]!.key).toBe('2029-06-26')
})
it('requires the partial phase locally and searches beyond the recommendation window for the next named view', () => {
  const date = Date.UTC(2010, 5, 25)
  const grazing = findAt('June 2010 partial eclipse', date)[0]!
  expect(grazing.key).toBe('2010-06-26')
  expect(grazing.warnings).toContain('Only the subtle outer shadow is above the horizon here.')
  const next = findAt('next partial eclipse', date)[0]!
  expect(next.key).toBe('2012-06-04')
  expect(eclipseAt(next.utcMs).phase).toBe('partial')
  const late = findAt('next total eclipse', Date.UTC(2037, 0, 1))[0]!
  expect(late.key).toBe('2043-09-19')
  expect(late.eclipse?.next).toBe(true)
  expect(late.eclipse?.recommended).toBeUndefined()
  expect(findAt('next total eclipse', afterLastUtcMs - 1)).toEqual([])
})
it('preserves mixed scopes and distinguishes the next opening from a better five-year choice', () => {
  const { items } = generateOpportunities(chicagoNight)
  const opening = items[0]!
  expect(opening.eclipse?.event.id).toBe('2025-03-14')
  expect(opening.utcMs).toBe(Date.parse('2025-03-14T06:58:48Z'))
  expect(opening.playback!.startUtcMs).toBeLessThan(opening.utcMs)
  const start = { utcMs: Date.parse('2026-01-01T08:00Z') }
  const local = query({ mode: 'local' }, start)
  expect(local[0]!.eclipse).toMatchObject({ next: true, event: { id: '2026-03-03' } })
  expect(local[1]!.eclipse).toMatchObject({ recommended: true, event: { id: '2026-08-28' } })
  const current = query({ mode: 'local' }, { utcMs: opening.utcMs + 20000 })
  expect(current[0]!.utcMs).toBeGreaterThanOrEqual(opening.utcMs + 20000)
  const visited = query({ mode: 'local', kind: 'total' }, { utcMs: Date.UTC(2026, 3, 1) })
  expect(visited[0]!.utcMs).toBeGreaterThan(Date.UTC(2027, 3, 1))
  expect(visited.every((o) => o.eclipse?.event.kind === 'total')).toBe(true)
})
it('picks an observable total phase near New York moonset, and keeps the hidden maximum inspectable', () => {
  const featured = query({ mode: 'featured' })
  expect(featured).toHaveLength(5)
  expect(featured[0]).toMatchObject({
    place: { name: 'Chicago' },
    landscapeId: 'open-prairie',
    visibility: 'clear',
  })
  const hawaii = featured.find((i) => i.place.name === 'Honolulu')!
  expect(hawaii.eclipse!.visibleTotalityMs).toBe(292000)
  const ny = featured.find((i) => i.place.name === 'New York')!
  expect(civil(ny.utcMs, ny.place.zone).clock).toMatch(/^06:11:/)
  expect(ny.eclipse!.visibleTotalityMs).toBe(1174000)
  expect(ny.playback!.endUtcMs).toBe(Date.parse('2026-03-03T11:24:10Z'))
  expect(ny.playback!.speed).toBe(600)
  const peak = atEclipseTime(ny, ny.eclipse!.event.peak)
  expect(peak.visibility).toBe('blocked')
  expect(peak.targets[0]!.altitudeDeg).toBeCloseTo(-1.77, 1)
  expect(peak.id).toBe(ny.id)
  expect(peak.eclipse?.bestUtcMs).toBe(ny.utcMs)
  const alternatives = query(
    { mode: 'locations', eventId: ny.key },
    { site: ny.site, place: ny.place },
  )
  expect(alternatives).toHaveLength(3)
  expect(alternatives.every((o) => o.key === ny.key && o.place.name !== ny.place.name)).toBe(true)
  expect(alternatives[0]!.visibility).toBe('clear')
})
it('handles two horizon crossings in an event and excludes the intervening gap', () => {
  const event = eventById('1927-12-08')!
  const site = { ...chicago.site, latitudeDeg: 68 }
  const result = localCircumstances(event, site)
  expect(result.intervals).toHaveLength(2)
  const height = (epochUtcMs: number) => lunarAt(observeAt({ site, epochUtcMs }, 0)).altitudeDeg
  const [a, b] = result.intervals
  expect(a!.startUtcMs).toBe(secondAfter(event.p1))
  expect(b!.endUtcMs).toBe(secondAfter(event.p4))
  expect(a!.endUtcMs).toBeLessThan(b!.startUtcMs)
  expect(height(a!.endUtcMs - 1000)).toBeGreaterThan(0)
  expect(height(a!.endUtcMs)).toBeLessThan(0)
  expect(height(b!.startUtcMs - 1000)).toBeLessThan(0)
  expect(height(b!.startUtcMs)).toBeGreaterThan(0)
})
it('opens on the risen Moon when only the final shading reaches the selected site', () => {
  const tokyo = destinations.find((x) => x.place.name === 'Tokyo')!
  const item = query({ mode: 'year', year: 2025 }, tokyo)[0]!
  expect(item.eclipse?.visibleTotalityMs).toBe(0)
  expect(item.eclipse?.riseUtcMs).toBeGreaterThan(item.eclipse!.event.peak)
  expect(item.playback?.startUtcMs).toBe(item.eclipse?.riseUtcMs)
  expect(item.utcMs).toBeGreaterThan(item.playback!.startUtcMs!)
  expect(eclipseAt(item.utcMs).phase).toBe('penumbral')
  expect(item.warnings).toContain('Totality is below the horizon at this location.')
})
it('re-evaluates the configured sky, retains the original and never silently enables a layer', () => {
  const legacy = query({ mode: 'year', year: 2025 }, { conditions: defaultConditions })[0]!
  expect(legacy.eclipse!.legacy).toBe(true)
  const off = query(
    { mode: 'year', year: 2025 },
    { conditions: { ...naturalLight, moonlight: false } },
  )[0]!
  expect(off.visibility).toBe('blocked')
  expect(off.warnings).toContain('Moonlight is off in this sky.')
  const blocked = query(
    { mode: 'search', query: 'next total eclipse' },
    { conditions: { ...naturalLight, moonlight: false } },
  )[0]!
  expect(blocked.key).toBe('2025-03-14')
  expect(blocked.warnings).toContain('Moonlight is off in this sky.')
  expect(blocked.eclipse?.next).toBeUndefined()
  expect(blocked.eclipse?.recommended).toBeUndefined()
  const req = {
    ...chicagoNight,
    conditions: {
      ...naturalLight,
      weather: cloudField(
        { ...defaultClouds('broken'), enabled: true },
        chicagoNight.utcMs,
        chicago.site.elevationM,
      ),
    },
  }
  const item = query({ mode: 'year', year: 2025 }, req)[0]!
  expect(item.original?.warnings.join(' ')).toMatch(/Clouds/)
  expect(item.visibility).toBe('clear')
  expect(item.id).toBe(item.original!.id)
  expect(item.utcMs).not.toBe(item.original!.utcMs)
  expect(atEclipseTime(item, item.original!.utcMs, undefined, req).visibility).toBe(
    item.original!.visibility,
  )
})
