import { shallowRef } from 'vue'

export type CarbonSection = 'conditions' | 'display' | 'shower' | 'place' | 'aurora' | 'guides'
export type SkyPage = 'highlights' | 'find' | 'overview' | 'atmosphere' | 'stars' | CarbonSection

export const skyTitles: Record<SkyPage, string> = {
  highlights: 'Sky',
  overview: 'In this sky',
  find: 'Find',
  place: 'Observation',
  atmosphere: 'Atmosphere',
  stars: 'Stars & planets',
  conditions: 'Sky conditions',
  display: 'Sky display',
  shower: 'Meteors',
  guides: 'Sky guides',
  aurora: 'Aurora',
}

// Find and the subject directory share these destinations. The same editor
// can also appear beside the composition, without becoming a second page.
export const skyDestinations = {
  aurora: 'aurora',
  display: 'display',
  conditions: 'conditions',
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
  readonly page: SkyPage
  readonly opener: HTMLElement | null
  readonly scroll: number
}

// Lives exactly as long as the mounted observation. History is local to one
// panel, independent of the camera's Back to view and the scenario library.
export function useSkyPages() {
  const page = shallowRef<SkyPage>('highlights')
  const history = shallowRef<readonly SkyReturn[]>([])
  function open(
    target: SkyPage,
    opener: HTMLElement | null = null,
    scroll = 0,
    position: CompositionPosition | null = null,
  ) {
    if (target === page.value) return
    // A result can point to a second item in the very panel that opened
    // Find. Retain both visits until the observer returns through results.
    const earlier =
      page.value === 'find' ? -1 : history.value.findIndex((entry) => entry.page === target)
    history.value =
      target === 'highlights'
        ? []
        : earlier >= 0
          ? history.value.slice(0, earlier)
          : [...history.value, { page: page.value, opener, scroll, position }]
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
