import { shallowRef } from 'vue'
import { research } from '../../exploration/research'

export const cloudUpgradeHint = research
  ? 'Clouds require the new atmosphere. Save this sky, then choose Save a copy → Use new atmosphere.'
  : 'Clouds require the new atmosphere. Save this view first. In Library, open the photo’s options and choose Duplicate → Use new atmosphere. Then open the copy.'

export type CarbonSection =
  'conditions' | 'display' | 'shower' | 'place' | 'aurora' | 'clouds' | 'guides'
export type CloudTab = 'weather' | 'placements'
export type SkyPage =
  'highlights' | 'list' | 'find' | 'overview' | 'atmosphere' | 'stars' | CarbonSection

export const skyTitles: Record<SkyPage, string> = {
  highlights: 'Highlights',
  list: 'Observing list',
  overview: 'In this sky',
  find: 'Find',
  place: 'Observation',
  atmosphere: research ? 'Atmosphere' : 'Environment',
  stars: 'Stars & planets',
  conditions: 'Sky conditions',
  display: 'Sky display',
  shower: 'Meteors',
  guides: 'Sky guides',
  aurora: 'Aurora',
  clouds: 'Clouds',
}

// Find and the subject directory share these destinations. The same editor
// can also appear beside the composition, without becoming a second page.
export const skyDestinations = {
  list: 'list',
  aurora: 'aurora',
  auroraSeed: 'aurora',
  clouds: 'clouds',
  cloudSeed: 'clouds',
  cloudWind: 'clouds',
  cloudPlacements: 'clouds',
  cloudQuality: 'display',
  diskScale: 'display',
  display: 'display',
  conditions: 'conditions',
  brightness: 'conditions',
  clarity: 'conditions',
  referenceObserver: 'conditions',
  observerSeed: 'conditions',
  guides: 'guides',
  observation: 'place',
  landscape: 'display',
  meteors: 'shower',
  overview: 'overview',
} as const satisfies Record<string, SkyPage>

export function skyDestination(destination: string): SkyPage | undefined {
  return Object.hasOwn(skyDestinations, destination)
    ? skyDestinations[destination as keyof typeof skyDestinations]
    : undefined
}

interface CompositionPosition {
  readonly section: CarbonSection | null
  readonly meteorId: string | null
}

interface SkyReturn {
  readonly position: CompositionPosition | null
  readonly cloudTab: CloudTab | null
  readonly page: SkyPage
  readonly opener: HTMLElement | null
  readonly scroll: number
}

// Lives exactly as long as the mounted observation. History is local to one
// panel, independent of the camera's Return to previous view and the scenario library.
export function useSkyPages() {
  const page = shallowRef<SkyPage>('highlights')
  const history = shallowRef<readonly SkyReturn[]>([])
  function open(
    target: SkyPage,
    opener: HTMLElement | null = null,
    scroll = 0,
    position: CompositionPosition | null = null,
    cloudTab: CloudTab | null = null,
  ) {
    if (target === page.value) return
    // A result can point to a second item in the very panel that opened
    // Find. Retain both visits until the observer returns through results.
    // A quality shortcut should return to this editor even when Sky display
    // also appears further back in the navigation stack.
    const earlier =
      page.value === 'find' || (cloudTab && target === 'display')
        ? -1
        : history.value.findIndex((entry) => entry.page === target)
    history.value =
      target === 'highlights'
        ? []
        : earlier >= 0
          ? history.value.slice(0, earlier)
          : [...history.value, { page: page.value, opener, scroll, position, cloudTab }]
    page.value = target
  }
  function back() {
    const entry = history.value.at(-1)
    if (!entry) return
    history.value = history.value.slice(0, -1)
    page.value = entry.page
    return entry
  }
  return { page, history, open, back }
}
