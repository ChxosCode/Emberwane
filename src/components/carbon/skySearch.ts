import { examples, type ExampleId } from '../../observer/examples'
import { meteorTime } from '../../observer/meteorSummary'
import type { SkyChoice } from '../../observer/useCelestial'
import type { AuthoredId, ResolvedMeteor } from '../../scenarios/meteors/types'
import type { skyDestinations } from './skyRoutes'

export type Destination =
  keyof typeof skyDestinations | 'settings' | 'camera' | 'scenario' | 'activity' | 'library'
type Match = {
  key: string
  name: string
  subtitle: string
  group: string
}
export type SearchResult = Match &
  (
    | { kind: 'object'; target: SkyChoice }
    | { kind: 'control'; destination: Destination }
    | { kind: 'meteor'; id: AuthoredId }
    | { kind: 'visit'; example: ExampleId }
  )

const destinations: ReadonlyArray<readonly [Destination, string, string]> = [
  ['overview', 'In this sky', 'view all composition authored meteors sequence'],
  ['meteors', 'Meteor shower', 'flights entry markers paths spectral enhancement glow'],
  ['activity', 'Meteor activity', 'sightings local all sky find a meteor'],
  ['aurora', 'Aurora settings', 'northern lights southern lights curtains sky bands'],
  [
    'clouds',
    'Cloud settings',
    'clouds weather cloud cover coverage amount size formation vertical growth development seed regenerate',
  ],
  ['cloudWind', 'Cloud wind', 'clouds weather speed direction travel heading drift'],
  [
    'cloudPlacements',
    'Cloud placements',
    'clouds weather add cloud place clearing clear a gap move locate pin',
  ],
  ['cloudQuality', 'Cloud quality', 'clouds rendering resolution performance balanced detail high'],
  ['landscape', 'Landscape', 'terrain mountain valley open prairie'],
  ['conditions', 'Sky conditions', 'light pollution extinction visibility observer'],
  ['guides', 'Sky guides', 'identify constellations labels'],
  ['display', 'Sky display', 'stars planets milky way twinkling'],
  ['observation', 'Time & place', 'astronomy details date site location'],
  ['settings', 'Observation settings', 'restart setup observer location date time shower'],
  ['camera', 'Camera', 'zoom aim field of view bearing'],
  ['scenario', 'Scenario', 'opening composition preview'],
  ['library', 'My scenarios', 'library saved skies import share'],
]
const visits = (Object.keys(examples) as ExampleId[]).map((example) => ({
  example,
  name: examples[example].label,
  subtitle: examples[example].description,
}))

// Catalog identifiers have their own matching rules. User titles can contain
// arbitrary Unicode, including scripts and symbols absent from that catalog.
function normalize(text: string) {
  return text.normalize('NFC').toLowerCase().trim()
}

export function findInObservation(
  query: string,
  shower: string,
  aurora: string,
  events: readonly ResolvedMeteor[],
  active: boolean,
  clouds = 'Off',
): SearchResult[] {
  const q = normalize(query)
  const words = q.split(/\s+/u)
  const matches = (name: string) => {
    const haystack = normalize(name)
    return words.every((word) => haystack.includes(word))
  }
  const entries: SearchResult[] = []
  const subtitles: Partial<Record<Destination, string>> = {
    meteors: shower,
    aurora,
    clouds,
    cloudWind: 'Speed and direction',
    cloudPlacements: 'Add a cloud or clear a gap',
    cloudQuality: 'Sky display · This device',
  }
  for (const [destination, name, aliases] of destinations) {
    if (!active && destination === 'activity') continue
    const subtitle = subtitles[destination] ?? ''
    if (
      q
        ? !matches([name, aliases, subtitle].join(' '))
        : !['aurora', 'overview', 'meteors', 'clouds'].includes(destination)
    )
      continue
    entries.push({
      kind: 'control',
      key: 'control:' + destination,
      destination,
      name,
      subtitle,
      group: 'Controls',
    })
  }
  const ordered = [...events].sort((a, b) => a.entry.utcMs - b.entry.utcMs)
  for (const [i, event] of ordered.entries()) {
    const name = event.definition.name || 'Authored ' + event.shower.singular
    if (q && !matches(name + ' authored meteor ' + event.shower.name)) continue
    const id = event.definition.id
    const at = event.entry.utcMs
    const stamp = meteorTime(at)
    const duplicate = ordered[i - 1]?.entry.utcMs === at || ordered[i + 1]?.entry.utcMs === at
    entries.push({
      kind: 'meteor',
      key: id,
      id,
      group: 'Authored meteors',
      name,
      subtitle: duplicate ? stamp + ' · #' + (i + 1) : stamp,
    })
  }
  for (const visit of visits) {
    if (
      q
        ? !matches(visit.name + ' example explore')
        : !['watch', 'watchPerseids', 'winter'].includes(visit.example)
    )
      continue
    entries.push({ ...visit, key: 'visit:' + visit.example, kind: 'visit', group: 'Explore' })
  }
  return entries
}

export function mergeResults(
  query: string,
  choices: readonly SkyChoice[],
  entries: readonly SearchResult[],
): SearchResult[] {
  const objects = choices.map((target): SearchResult => ({
    kind: 'object',
    target,
    key: 'object:' + target.id,
    name: target.name,
    subtitle: target.subtitle,
    group: query.trim() ? 'Objects' : target.group,
  }))
  // Keep object results first to preserve Enter and alias lookup in Find in sky.
  return [...objects, ...entries]
}
