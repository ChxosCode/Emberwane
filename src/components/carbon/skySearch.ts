import { publicVisits } from '../../exploration/visits'
import { showerRegistry } from '../../simulation/showers'
import { examples, type ExampleId } from '../../observer/examples'
import { meteorTime } from '../../observer/meteorSummary'
import type { SkyChoice } from '../../observer/useCelestial'
import type { AuthoredId, ResolvedMeteor } from '../../scenarios/meteors/types'
import type { skyDestinations } from './skyRoutes'

export type Destination =
  | keyof typeof skyDestinations
  | 'location'
  | 'time'
  | 'speed'
  | 'lastMeteor'
  | 'watchAgain'
  | 'list'
  | 'help'
  | 'simulationSeed'
  | 'replay'
  | 'settings'
  | 'camera'
  | 'scenario'
  | 'activity'
  | 'library'
type Match = {
  key: string
  name: string
  subtitle: string
  group: string
}
export type SearchResult = Match &
  (
    | { kind: 'opportunity'; suggestion: import('../../opportunities/suggestions').Suggestion }
    | { kind: 'place'; place: import('../../exploration/places').Destination }
    | { kind: 'object'; target: SkyChoice }
    | { kind: 'control'; destination: Destination }
    | { kind: 'setup'; showerId: string }
    | { kind: 'meteor'; id: AuthoredId }
    | { kind: 'visit'; example: ExampleId; hint?: string }
  )

// Ambiguous verbs start with observation-wide controls. Keep aliases
// separate from the explanatory text so a subtitle cannot steal Enter.
const destinations: ReadonlyArray<
  readonly [destination: Destination, name: string, aliases: string, detail: string]
> = [
  [
    'time',
    'Change time',
    'daylight date now local clock UTC calendar',
    'Preview a different moment',
  ],
  [
    'location',
    'Change location',
    'city site place coordinates elevation',
    'Preview another observing site',
  ],
  [
    'settings',
    'Observation settings',
    'change switch choose shower configure set up setup restart start',
    'Change shower, start time or site',
  ],
  [
    'observation',
    'Time & place',
    'astronomy current details date site location utc',
    'Read the current sky and site',
  ],
  [
    'speed',
    'Playback speed',
    'simulation rate faster slower accelerate',
    'Choose a rate beside the clock',
  ],
  [
    'help',
    'Help and guides',
    'instructions shortcuts controls learn documentation downloads',
    'Using this view, shortcuts and downloads',
  ],
  ['meteors', 'Meteor shower', 'meteors flights entry markers paths spectral enhancement glow', ''],
  [
    'activity',
    'Meteor activity',
    'meteors sightings local all sky find a meteor',
    'Inspect a flight or search for one',
  ],
  [
    'overview',
    'In this sky',
    'view all composition authored meteors sequence',
    'Review the working sky and authored meteors',
  ],
  ['aurora', 'Aurora settings', 'northern lights southern lights curtains sky bands', ''],
  [
    'clouds',
    'Cloud settings',
    'clouds weather cloud cover coverage amount size formation vertical growth development regenerate',
    '',
  ],
  [
    'cloudWind',
    'Cloud wind',
    'clouds weather speed direction travel heading drift',
    'Speed and direction of the clouds',
  ],
  [
    'cloudPlacements',
    'Cloud placements',
    'clouds weather add cloud place clearing clear a gap move locate pin',
    'Add a cloud or clear a gap',
  ],
  [
    'cloudQuality',
    'Cloud quality',
    'clouds rendering resolution performance balanced detail high',
    'Sky display · This device',
  ],
  [
    'diskScale',
    'Sun and Moon scale',
    'solar lunar disk disc size larger bigger enlarge enhanced astronomical apparent diameter',
    'Sky display · Astronomical or Enhanced',
  ],
  [
    'landscape',
    'Landscape',
    'terrain mountain valley open prairie',
    'Choose the scene and horizon',
  ],
  [
    'brightness',
    'Sky brightness',
    'light pollution moonless darkness dark sky',
    'Brightness preset and moonless sky',
  ],
  [
    'clarity',
    'Atmospheric clarity',
    'extinction transparency haze',
    'Atmospheric extinction and visibility',
  ],
  [
    'referenceObserver',
    'Reference observer',
    'sightings field observer direction limiting magnitude',
    'Field direction and detection settings',
  ],
  ['conditions', 'Sky conditions', 'visibility moonlight', 'Visibility and reference observer'],
  ['guides', 'Sky guides', 'identify constellations labels', 'Constellation figures and names'],
  [
    'display',
    'Sky display',
    'appearance stars planets milky way twinkling',
    'Appearance of stars and the Milky Way',
  ],
  ['camera', 'Camera', 'zoom aim field of view bearing', 'Aim or change the field of view'],
  [
    'replay',
    'Replay featured meteor',
    'watch again replay featured',
    'Restore its framing and play at 1×',
  ],
  [
    'simulationSeed',
    'Simulation seed',
    'meteor shower random regenerate',
    'Generated meteors · Review before restart',
  ],
  ['observerSeed', 'Observer seed', 'reference sightings random', 'Simulated reference sightings'],
  ['auroraSeed', 'Aurora seed', 'auroral curtains random', 'Pattern of the aurora'],
  ['cloudSeed', 'Cloud seed', 'clouds weather random', 'Pattern of the weather'],
  [
    'scenario',
    'Scenario',
    'opening composition preview',
    'Review the opening or change its framing',
  ],
  [
    'library',
    'My scenarios',
    'library saved skies import share',
    'Open a saved sky or resume private work',
  ],
]
const visits = (Object.keys(examples) as ExampleId[]).map((example) => ({
  example,
  name: examples[example].label,
  subtitle: examples[example].description,
}))

// Catalog identifiers have their own matching rules. User titles can contain
// arbitrary Unicode, including scripts and symbols absent from that catalog.
function normalize(text: string) {
  return text.normalize('NFC').toLowerCase().trim().replace(/\s+/gu, ' ')
}

export function findInObservation(
  query: string,
  shower: string,
  aurora: string,
  events: readonly ResolvedMeteor[],
  active: boolean,
  clouds = 'Off',
  available: { guided?: boolean; featured: boolean; opening: boolean; cloudEditing?: boolean } = {
    featured: false,
    opening: false,
  },
): SearchResult[] {
  const guided = available.guided === true
  const q = normalize(query)
  const words = q.split(' ')
  const matches = (name: string) => {
    const haystack = normalize(name)
    return words.every((word) => haystack.includes(word))
  }
  const entries: SearchResult[] = []
  // A full name or singular shower name is unambiguous. A constellation
  // or a partial catalog designation (Gemini, α Gem) stays a normal search.
  const setupIntent = /^(?:change|set ?up|configure) /.test(q)
  const subject = q
    .replace(/^(?:watch|change (?:shower )?to|set ?up|configure) (?:the )?/, '')
    .replace(/ here$/, '')
    .replace(/ (?:meteor )?shower$/, '')
  const stream = subject
    ? showerRegistry.list.find((s) => [s.name, s.singular].some((n) => normalize(n) === subject))
    : undefined
  const primary =
    stream &&
    visits.find(
      (v) => examples[v.example].action === 'watch' && examples[v.example].shower.id === stream.id,
    )
  if (stream) {
    entries.push({
      kind: 'setup',
      key: 'setup:' + stream.id,
      showerId: stream.id,
      name: 'Set up ' + stream.name + ' here',
      subtitle: 'Review the date and site before starting',
      group: stream.name,
    })
    if (primary) {
      const visit: SearchResult = {
        ...primary,
        key: 'visit:' + primary.example,
        kind: 'visit',
        group: stream.name,
        hint: 'Temporary visit · ' + primary.subtitle.split('.')[0],
      }
      if (setupIntent) entries.push(visit)
      else entries.unshift(visit)
    }
  }
  const live: Partial<Record<Destination, string>> = { meteors: shower, aurora, clouds }
  const guidedDestinations: typeof destinations = [
    [
      'list',
      'Observing list',
      'view all stars nearby here tonight highlights',
      'Subjects and controls in this sky',
    ],
    [
      'meteors',
      'Meteors',
      'meteor shower brightness activity fireball frequency regenerate natural',
      'Adjust seasonal activity, brightness and fireballs',
    ],
    [
      'lastMeteor',
      'Last meteor',
      'replay last recent streak crossing',
      'Recall a meteor from your view',
    ],
    [
      'activity',
      'Meteor activity',
      'meteors find a meteor bright crossing recent all sky',
      'Replay a crossing or find another',
    ],
    [
      'replay',
      'Replay featured meteor',
      'replay featured inspect',
      'Pause at the featured crossing',
    ],
    ['watchAgain', 'Watch again', 'watch featured replay', 'Play the featured crossing at 1×'],
    [
      'conditions',
      'Sky conditions',
      'sunlight moonlight visibility light',
      'Natural light, darkness and clarity',
    ],
    [
      'settings',
      'Observation settings',
      'change shower setup restart start',
      'Review dates and viewing conditions',
    ],
    [
      'scenario',
      'Save observation',
      'snapshot bookmark save as new update',
      'Keep this moment and camera in your Library',
    ],
    [
      'library',
      'Library',
      'saved observations skies import export share resume previous session',
      'Open a saved observation or resume your previous session',
    ],
    [
      'overview',
      'In this sky',
      'observation details saved meteors authored',
      'Review this observation and its meteors',
    ],
    ...destinations.filter(
      ([id]) =>
        ![
          'referenceObserver',
          'observerSeed',
          'simulationSeed',
          'auroraSeed',
          'cloudSeed',
          'settings',
          'conditions',
          'meteors',
          'activity',
          'replay',
          'library',
          'scenario',
          'overview',
        ].includes(id),
    ),
  ]
  for (const [destination, name, aliases, detail] of guided ? guidedDestinations : destinations) {
    if (
      (!active && (destination === 'activity' || destination === 'lastMeteor')) ||
      (!available.featured && (destination === 'replay' || destination === 'watchAgain'))
    )
      continue
    if (
      available.cloudEditing === false &&
      ['cloudPlacements', 'cloudSeed', 'cloudWind'].includes(destination)
    )
      continue
    const opening = !guided && destination === 'scenario' && available.opening
    const subtitle = opening ? 'Review or replay this sky’s opening' : (live[destination] ?? detail)
    if (
      q
        ? !matches([name, aliases, live[destination], opening ? 'replay' : ''].join(' '))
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
    if (visit === primary || (guided && !publicVisits.has(visit.example))) continue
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
