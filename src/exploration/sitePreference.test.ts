import { afterEach, expect, it, vi } from 'vitest'
import { chicago, destinations } from './places'
import { rememberSite, startupSite } from './sitePreference'

afterEach(() => vi.unstubAllGlobals())

it('keeps precise coordinates, elevation and zone without the date or other destination data', () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  })
  expect(startupSite()).toBe(chicago)
  const site = { latitudeDeg: -24.833, longitudeDeg: 135.646, elevationM: 525.5 }
  const place = { name: 'Custom site', zone: 'Australia/Darwin' }
  const travel = { site, place, utcMs: 1729800000000 }
  rememberSite(travel)
  expect(startupSite()).toEqual({ site, place })
  expect(storage.size).toBe(1)
  expect(JSON.parse(storage.get('emberwane.lastSite')!)).toEqual({ site, place })
})

it('falls back to Chicago if local preferences are unavailable or untrustworthy', () => {
  const { site, place } = destinations.find((d) => d.place.name === 'Tokyo')!
  for (const item of [
    'bad JSON',
    JSON.stringify({ place, site: { ...site, elevationM: 18000 } }),
    JSON.stringify({ place, site: { ...site, latitudeDeg: '9' } }),
    JSON.stringify({ place: { ...place, name: '\n' }, site }),
    JSON.stringify({ place: { ...place, zone: 'Mars/Test' }, site }),
    JSON.stringify({ place, site, utcMs: 900 }),
  ]) {
    vi.stubGlobal('window', { localStorage: { getItem: () => item } })
    expect(startupSite()).toBe(chicago)
  }
  vi.stubGlobal('window', {
    get localStorage() {
      throw Error('Storage disabled')
    },
  })
  expect(() => rememberSite({ site, place })).not.toThrow()
  expect(startupSite()).toBe(chicago)
})
