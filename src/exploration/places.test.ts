import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { matchLocations, placeForSite, readCatalog } from './places'

it('recognizes existing curated sites and never guesses a manual zone', () => {
  expect(placeForSite({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 })).toEqual({
    name: 'Chicago',
    zone: 'America/Chicago',
  })
  expect(placeForSite({ latitudeDeg: 42, longitudeDeg: -88, elevationM: 200 })).toEqual({
    name: 'Custom site',
    zone: 'UTC',
  })
})
it('searches the delivered geographic index with regions and common aliases', async () => {
  const bytes = readFileSync('src/assets/places.bin')
  const catalog = await readCatalog(new Response(bytes).body!)
  expect(catalog.cities.length).toBeGreaterThan(50000)
  const search = (q: string) => matchLocations(catalog, q)
  expect(search('Tokyo')[0]).toMatchObject({ place: { name: 'Tokyo', zone: 'Asia/Tokyo' } })
  expect(search('Paris')[0]).toMatchObject({ place: { name: 'Paris', zone: 'Europe/Paris' } })
  expect(search('Sao Paulo')[0]?.place.name).toBe('São Paulo')
  expect(search('Tromso')[0]?.place.name).toBe('Tromsø')
  expect(search('Springfield').map((p) => p.region)).toEqual(
    expect.arrayContaining([
      'Illinois, United States',
      'Massachusetts, United States',
      'Missouri, United States',
    ]),
  )
  expect(search('Springfield, Illinois')[0]?.region).toBe('Illinois, United States')
  expect(search('no-such-city-9999')).toEqual([])
})
