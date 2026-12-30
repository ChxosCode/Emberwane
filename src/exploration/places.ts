import type { ObserverSite } from '../astronomy/earth'
import { validZone } from './civil'
import { searchKey } from './searchKey'

export interface Place {
  name: string
  zone: string
}
export interface Travel {
  site: ObserverSite
  place: Place
  utcMs: number
}
export interface Destination {
  site: ObserverSite
  place: Place
  region: string
  unknownZone?: string
}

function destination(
  name: string,
  region: string,
  zone: string,
  latitudeDeg: number,
  longitudeDeg: number,
  elevationM: number,
): Destination {
  const site = { latitudeDeg, longitudeDeg, elevationM }
  return validZone(zone)
    ? { place: { name, zone }, site, region }
    : { place: { name, zone: 'UTC' }, site, region, unknownZone: zone }
}

// Keep the exact sites of the starter observation and guided visits.
// Curated destinations and numeric entry work even if the index is unavailable.
export const chicago = destination(
  'Chicago',
  'Illinois, United States',
  'America/Chicago',
  41.8781,
  -87.6298,
  180,
)
export const destinations = [
  chicago,
  destination('Tokyo', 'Japan', 'Asia/Tokyo', 35.6762, 139.6503, 40),
  destination('Tromsø', 'Norway', 'Europe/Oslo', 69.6492, 18.9553, 10),
  destination('Vancouver', 'British Columbia, Canada', 'America/Vancouver', 49.2827, -123.1207, 2),
  destination('Atacama', 'Northern Chile', 'America/Santiago', -30, -70, 1800),
  destination(
    'Kelso Dunes',
    'California, United States',
    'America/Los_Angeles',
    34.89,
    -115.71,
    800,
  ),
  destination('Duluth', 'Minnesota, United States', 'America/Chicago', 46.78, -92.1, 200),
  destination('The Entrance', 'New South Wales, Australia', 'Australia/Sydney', -33.34, 151.5, 10),
]

export function placeForSite(site: ObserverSite): Place {
  const match = destinations.find(
    ({ site: p }) => p.latitudeDeg === site.latitudeDeg && p.longitudeDeg === site.longitudeDeg,
  )
  return match ? { ...match.place } : { name: 'Custom site', zone: 'UTC' }
}

interface Catalog {
  regions: string[]
  zones: string[]
  cities: [
    key: string,
    name: string,
    area: number,
    zone: number,
    lat: number,
    lon: number,
    elevation: number,
  ][]
}

export async function readCatalog(stream: ReadableStream<Uint8Array<ArrayBuffer>>) {
  const archive = new Response(stream.pipeThrough(new DecompressionStream('gzip')))
  const catalog = (await archive.json()) as Catalog
  const regions = new Intl.DisplayNames('en', { type: 'region' })
  const labels = catalog.regions.map((entry) => {
    const [country, area] = entry.split('\t')
    const name = regions.of(country!) ?? country!
    const display = !area || area === name ? name : area + ', ' + name
    return {
      display,
      key: searchKey(
        display + ' ' + country + (country === 'US' ? ' USA' : country === 'GB' ? ' UK' : ''),
      ),
    }
  })
  return { ...catalog, labels }
}

let index: ReturnType<typeof readCatalog> | undefined
async function fetchCatalog() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch(new URL('../assets/places.bin', import.meta.url), {
      signal: controller.signal,
    })
    if (!response.ok || !response.body) throw Error('Locations unavailable')
    return await readCatalog(response.body)
  } finally {
    clearTimeout(timer)
  }
}

export function matchesCurated(query: string) {
  const key = searchKey(query)
  return destinations.filter((p) => searchKey(p.place.name + ' ' + p.region).includes(key))
}

// Preserve the population order within each strength of match. Avoid
// creating JS objects or computing wall clocks for every search candidate.
export function matchLocations(
  catalog: Awaited<ReturnType<typeof readCatalog>>,
  query: string,
  limit = 8,
): Destination[] {
  const key = searchKey(query)
  if (!key) return []
  const [first, ...rest] = key.split(' ')
  const groups: number[][] = [[], [], [], []]
  for (let i = 0; i < catalog.cities.length; i++) {
    const row = catalog.cities[i]!
    const names = row[0]
    if (!names.includes(first!)) continue
    const regionMatches =
      rest.length &&
      rest.every((word) => names.includes(word) || catalog.labels[row[2]]!.key.includes(word))
    const rank =
      names === key || names.startsWith(key + '|')
        ? 0
        : names.startsWith(key) || names.includes('|' + key + '|') || names.endsWith('|' + key)
          ? 1
          : regionMatches || names.includes(' ' + key) || names.includes('|' + key)
            ? 2
            : names.includes(key)
              ? 3
              : -1
    if (rank >= 0 && groups[rank]!.length < limit + destinations.length) groups[rank]!.push(i)
  }
  const results = matchesCurated(key)
  for (const i of groups.flat()) {
    if (results.length >= limit) break
    const [names, display, region, zone, lat, lon, elevation] = catalog.cities[i]!
    const name = display || names.split('|')[0]!
    if (
      results.some(
        (r) =>
          searchKey(r.place.name) === searchKey(name) &&
          Math.abs(r.site.latitudeDeg - lat) < 0.1 &&
          Math.abs(r.site.longitudeDeg - lon) < 0.1,
      )
    )
      continue
    results.push(
      destination(name, catalog.labels[region]!.display, catalog.zones[zone]!, lat, lon, elevation),
    )
  }
  return results.slice(0, limit)
}

export async function searchPlaces(query: string, limit = 8): Promise<Destination[]> {
  if (!searchKey(query)) return destinations.slice(0, limit)
  index ??= fetchCatalog().catch((error) => {
    index = undefined
    throw error
  })
  return matchLocations(await index, query, limit)
}
