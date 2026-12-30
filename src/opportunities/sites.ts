import type { Family } from './types'
import { destinations, type Destination } from '../exploration/places'
import { validZone } from '../exploration/civil'

// Additional sites are rows of Emberwane's bundled GeoNames place index
// (src/assets/places.bin). Coordinates describe the astronomical observer
// only. This list does not change the ordinary location picker's presets.
function site(
  name: string,
  region: string,
  zone: string,
  latitudeDeg: number,
  longitudeDeg: number,
  elevationM: number,
): Destination {
  const ok = validZone(zone)
  return {
    place: { name, zone: ok ? zone : 'UTC' },
    region,
    site: { latitudeDeg, longitudeDeg, elevationM },
    ...(!ok ? { unknownZone: zone } : {}),
  }
}
export const observingSites: readonly Destination[] = [
  ...destinations,
  site('Quito', 'Ecuador', 'America/Guayaquil', -0.22985, -78.52495, 2854),
  site('Cape Town', 'South Africa', 'Africa/Johannesburg', -33.92584, 18.42322, 25),
  site('Nairobi', 'Kenya', 'Africa/Nairobi', -1.28333, 36.81667, 1684),
  site('Marrakesh', 'Morocco', 'Africa/Casablanca', 31.63416, -7.99994, 457),
  site('Honolulu', 'Hawaii, United States', 'Pacific/Honolulu', 21.30694, -157.85833, 5),
  site('Fairbanks', 'Alaska, United States', 'America/Anchorage', 64.83778, -147.71639, 136),
  site('Ushuaia', 'Argentina', 'America/Argentina/Ushuaia', -54.81084, -68.31591, 6),
  site('Christchurch', 'New Zealand', 'Pacific/Auckland', -43.53333, 172.63333, 14),
  site('Singapore', 'Singapore', 'Asia/Singapore', 1.28967, 103.85007, 23),
  site('Longyearbyen', 'Svalbard', 'Arctic/Longyearbyen', 78.22334, 15.64689, 1),
]

// Search around a season at each destination, using the selected year.
// A failed search stays empty. Never borrow an event from another year.
const seasons: Record<string, [number, number, Family]> = {
  Chicago: [12, 14, 'meteors'],
  Tokyo: [8, 13, 'meteors'],
  Tromsø: [6, 21, 'geography'],
  Vancouver: [1, 15, 'stars'],
  Atacama: [7, 14, 'milky-way'],
  'Kelso Dunes': [8, 13, 'meteors'],
  Duluth: [10, 10, 'moonlight'],
  'The Entrance': [2, 14, 'stars'],
  Quito: [3, 20, 'twilight'],
  'Cape Town': [4, 15, 'stars'],
  Nairobi: [7, 14, 'milky-way'],
  Marrakesh: [12, 14, 'meteors'],
  Honolulu: [5, 18, 'moon-planet'],
  Fairbanks: [2, 15, 'dark'],
  Ushuaia: [9, 20, 'moonlight'],
  Christchurch: [7, 1, 'milky-way'],
  Singapore: [6, 10, 'planets'],
  Longyearbyen: [12, 21, 'geography'],
}

export const worldSamples = observingSites.flatMap(({ place, site }) => {
  const season = seasons[place.name]
  if (!season) return []
  const [month, day, subject] = season
  return [{ place, site, month, day, subject }]
})
