import { civil, displayDate } from '../../exploration/civil'
import type { Opportunity } from '../../opportunities/types'
import { watchDurationMs } from '../../observer/lunarVisit'
import copper from '../../assets/opportunities/eclipse-copper.jpg?no-inline'
import deep from '../../assets/opportunities/eclipse-deep.jpg?no-inline'
import brief from '../../assets/opportunities/eclipse-brief.jpg?no-inline'
import lowMoon from '../../assets/opportunities/eclipse-dawn.jpg?no-inline'
import partial from '../../assets/opportunities/eclipse-partial.jpg?no-inline'
import penumbral from '../../assets/opportunities/eclipse-penumbral.jpg?no-inline'
import dawn from '../../assets/opportunities/dawn.jpg?no-inline'
import dusk from '../../assets/opportunities/dusk.jpg?no-inline'
import lingering from '../../assets/opportunities/lingering.jpg?no-inline'
import polar from '../../assets/opportunities/polar-night.jpg?no-inline'
import midnight from '../../assets/opportunities/midnight-sun.jpg?no-inline'
import moonlit from '../../assets/opportunities/moonlit.jpg?no-inline'
import rising from '../../assets/opportunities/rising.jpg?no-inline'
import moonless from '../../assets/opportunities/moonless.jpg?no-inline'
import moonVenus from '../../assets/opportunities/moon-venus.jpg?no-inline'
import moonJupiter from '../../assets/opportunities/moon-jupiter.jpg?no-inline'
import brightPair from '../../assets/opportunities/bright-moon-pair.jpg?no-inline'
import planets from '../../assets/opportunities/planets.jpg?no-inline'
import marsJupiter from '../../assets/opportunities/mars-jupiter.jpg?no-inline'
import trio from '../../assets/opportunities/trio.jpg?no-inline'
import galaxy from '../../assets/opportunities/galactic.jpg?no-inline'
import fading from '../../assets/opportunities/galactic-dawn.jpg?no-inline'
import summer from '../../assets/opportunities/summer-triangle.jpg?no-inline'
import winter from '../../assets/opportunities/winter-triangle.jpg?no-inline'
import cross from '../../assets/opportunities/southern-cross.jpg?no-inline'
import dipper from '../../assets/opportunities/dipper-bowl.jpg?no-inline'
import square from '../../assets/opportunities/great-square.jpg?no-inline'
import belt from '../../assets/opportunities/orion-belt.jpg?no-inline'
import geminids from '../../assets/opportunities/geminids.jpg?no-inline'
import perseids from '../../assets/opportunities/perseids.jpg?no-inline'
import hale from '../../assets/opportunities/hale-bopp.jpg?no-inline'
import neowise from '../../assets/opportunities/neowise.jpg?no-inline'
import mcnaught from '../../assets/opportunities/mcnaught.jpg?no-inline'

// The guide illustrates subjects with small simulator captures. All dates,
// directions, visibility and visit targets come from the calculated opening.
export const worldStack: readonly string[] = [neowise, hale, galaxy]

const images: Record<string, string> = {
  dawn,
  dusk,
  'midnight-glow': lingering,
  'polar-night': polar,
  'midnight-sun': midnight,
  moonlit,
  rising,
  moonless,
  'summer-triangle': summer,
  'winter-triangle': winter,
  'southern-cross': cross,
  'dipper-bowl': dipper,
  'great-square': square,
  'orion-belt': belt,
  GEM: geminids,
  PER: perseids,
  'hale-bopp': hale,
  neowise,
  mcnaught,
}

export function photo(item: Opportunity): string {
  if (item.eclipse) {
    const { event } = item.eclipse
    // Shared gallery photographs illustrate the opening's local stage.
    // The dedicated catalog computes a disk for that exact instant.
    if (event.u1 === null || event.u4 === null || item.utcMs < event.u1 || item.utcMs >= event.u4)
      return penumbral
    if (event.u2 === null || event.u3 === null || item.utcMs < event.u2 || item.utcMs >= event.u3)
      return partial
    if ((item.targets[0]?.altitudeDeg ?? 90) < 12) return lowMoon
    if (event.u2 && event.u3 && event.u3 - event.u2 < 30 * 60000) return brief
    return event.id === '2018-07-27' ? deep : copper
  }
  if (item.family === 'milky-way') return item.playback ? fading : galaxy
  if (item.family === 'moon-planet') {
    if ((item.metrics?.moonFraction ?? 0) >= 0.48) return brightPair
    return item.key === 'Moon-Jupiter' ? moonJupiter : moonVenus
  }
  if (item.family === 'planets') {
    if (item.targets.length === 3) return trio
    return item.key === 'Mars-Jupiter' ? marsJupiter : planets
  }
  return images[item.key] ?? moonless
}

const titles: Record<string, string> = {
  galactic: 'Milky Way',
  'great-square': 'Great Square',
  'dipper-bowl': 'Dipper bowl',
  moonless: 'Moonless sky',
  rising: 'Rising Moon',
  dusk: 'Dusk',
}

export function shortTitle(item: Opportunity): string {
  if (item.family === 'moon-planet') return item.targets.map((t) => t.name).join(' & ')
  if (item.family === 'planets')
    return item.targets.length === 3 ? 'Planet trio' : item.title.replace(' and ', ' & ')
  if (item.key === 'moonlit')
    return (item.metrics?.moonFraction ?? 0) > 0.8 ? 'Moonlit night' : 'Moonlight'
  return titles[item.key] ?? item.title
}

export function clock(item: Opportunity): string {
  return civil(item.utcMs, item.place.zone).clock.slice(0, 5)
}

export function day(item: Opportunity, year = false): string {
  const date = displayDate(civil(item.utcMs, item.place.zone).date)
  return year ? date : date.slice(0, -5)
}

const bearings = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
]
export function direction(item: Opportunity): string {
  return bearings[Math.round(item.view.azimuth / 22.5) % bearings.length]!
}

export function watchLabel(item: Opportunity): string {
  if (item.eclipse) return 'Watch eclipse'
  if (item.family === 'milky-way' || item.key === 'dawn') return 'Watch dawn'
  if (item.key === 'dusk') return 'Watch dusk'
  if (item.key === 'rising') return 'Watch moonrise'
  if (item.key === 'midnight-sun') return 'Watch Sun'
  return 'Watch glow'
}

export function watchDuration(item: Opportunity): string {
  if (!item.playback) return ''
  const { endUtcMs } = item.playback
  const end = civil(endUtcMs, item.place.zone)
  const seconds = Math.max(1, Math.round(watchDurationMs(item) / 1000))
  const zone = end.offsetMs === civil(item.utcMs, item.place.zone).offsetMs ? '' : ' ' + end.short
  return 'Ends at ' + end.clock.slice(0, 5) + zone + ' · ' + seconds + ' s'
}
