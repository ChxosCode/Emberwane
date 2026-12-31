import {
  computed,
  inject,
  nextTick,
  onScopeDispose,
  provide,
  reactive,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
} from 'vue'
import type { Observer } from '../observer/scenarioPreview'
import { createDiscovery } from './client'
import { frameOpportunity } from './framing'
import { surprise } from './selection'
import { guideMemory, itinerary, type Mode } from './itinerary'
import { missingLayers, subjectNotice } from './layers'
import type { Horizon, Opportunity, Viewport } from './types'
import type { GuideSource } from './visit'

export interface Collection {
  horizon: Horizon
  items: Opportunity[]
  source: GuideSource
}
export interface LunarEntry {
  set?: Collection
  item?: Opportunity
  example?: boolean
}
interface Host {
  show(): void
  close(): void
  leave(): void
  visit(item: Opportunity, source: GuideSource, play: boolean, started: () => void): void
  notice(message: string): void
}

const key: InjectionKey<ReturnType<typeof createGuide>> = Symbol('observing-guide')
export function provideGuide(app: Observer, host: Host) {
  const guide = createGuide(app, host)
  provide(key, guide)
  return guide
}
export function useGuide() {
  return inject(key)!
}

export function visitViewport(width: number, height: number, watch = false): Viewport {
  const portrait = width <= 800 && height > width
  const bottom = (portrait ? 200 : 142) + (watch ? 50 : 0)
  return {
    width,
    height,
    insets: {
      top: Math.min(64, height * 0.14),
      bottom: Math.min(bottom, height * 0.38),
      left: width > 800 ? 90 : 8,
      right: 8,
    },
  }
}
const same = (a: Opportunity | null, b: Opportunity) => a?.id === b.id && a.utcMs === b.utcMs
function displayMode(where: () => Horizon) {
  const modes = reactive<Partial<Record<Horizon, Mode>>>({})
  return computed({
    get: () => modes[where()] ?? (where() === 'night' ? 'time' : 'photos'),
    set: (v: Mode) => {
      modes[where()] = v
    },
  })
}

function fit(item: Opportunity) {
  const viewport = visitViewport(innerWidth, innerHeight, !!item.playback)
  const framed = frameOpportunity(item, viewport)
  return {
    view: framed ?? frameOpportunity(item, { width: innerWidth, height: innerHeight }) ?? item.view,
    fold: !framed || innerHeight < 380,
  }
}

export function createGuide(
  app: Pick<
    Observer,
    | 'guideSource'
    | 'opportunity'
    | 'watchOpportunity'
    | 'visitMissing'
    | 'enableSubject'
    | 'watchState'
    | 'travel'
    | 'view'
    | 'inspection'
  >,
  host: Host,
  discoverySeed = crypto.getRandomValues(new Uint32Array(1))[0]!,
) {
  const engine = createDiscovery()
  const source = shallowRef<GuideSource | null>(null)
  const shown = shallowRef<Collection>()
  const route = shallowRef<Collection>()
  const lunar = shallowRef<LunarEntry>()
  const previewPlace = ref('')
  let stopPreview: (() => void) | undefined
  function borrowPreview(stop?: () => void) {
    stopPreview = stop
  }
  function releasePreview() {
    stopPreview?.()
    stopPreview = undefined
    previewPlace.value = ''
  }
  function eclipses(item?: Opportunity, example = false) {
    cancel()
    lunar.value = { ...(item?.eclipse && shown.value ? { item, set: shown.value } : {}), example }
  }
  function backFromEclipses() {
    releasePreview()
    lunar.value = undefined
    if (!busy.value && (!shown.value || shown.value.items.every((item) => item.eclipse)))
      void group('night')
  }
  const stops = shallowRef<Opportunity[]>([])
  const memory = guideMemory()
  const horizon = ref<Horizon>('night')
  const mode = displayMode(() => horizon.value)
  const visitHorizon = computed(() => route.value?.horizon ?? 'night')
  const browseMode = displayMode(() => visitHorizon.value)
  const pick = shallowRef<Opportunity | null>(null)
  const info = shallowRef<Opportunity | null>(null)
  const busy = ref(false),
    error = ref(''),
    surprising = ref(false),
    localOnly = ref(false)
  const expanded = ref(false),
    folded = ref(false),
    surprised = ref(false)
  const current = app.opportunity
  const items = computed(() => itinerary(shown.value?.items ?? [], horizon.value, mode.value))
  const chain = computed(() =>
    stops.value.map((o) => (current.value?.id === o.id ? current.value : o)),
  )
  const disabledReason = computed(() => subjectNotice(app.visitMissing.value))
  function openingFor(item: Opportunity) {
    return memory.opening(horizon.value, item, current.value)
  }
  function missingFor(item: Opportunity) {
    // Eclipse previews borrow the frozen source even when revisiting the same
    // instant. Their controls must describe what will actually be installed.
    if (same(current.value, item) && !item.eclipse) return app.visitMissing.value
    if (item.origin !== 'local' || !source.value) return []
    return missingLayers(item, source.value.request)
  }
  let pending: AbortController | undefined
  let isOpen = false
  let history: string[] = []
  let previousFamily: Opportunity['family'] | undefined
  let prepared: { set: Collection; item: Opportunity; about: boolean } | undefined

  function cancel() {
    pending?.abort()
    pending = undefined
    busy.value = surprising.value = false
  }
  function request() {
    cancel()
    error.value = ''
    return (pending = new AbortController())
  }
  function fail(cause: unknown, controller: AbortController) {
    if (controller.signal.aborted) return
    error.value = cause instanceof Error ? cause.message : 'Could not check this sky. Try again.'
    if (!isOpen) host.notice(error.value)
  }
  function end(controller: AbortController) {
    if (pending !== controller) return
    pending = undefined
    busy.value = surprising.value = false
  }
  function context() {
    return current.value && route.value ? route.value.source : app.guideSource()
  }
  async function search(base: GuideSource, h: Horizon, signal: AbortSignal): Promise<Collection> {
    const result = await engine.search(
      { ...base.request, horizon: h, viewport: { width: innerWidth, height: innerHeight } },
      signal,
    )
    signal.throwIfAborted()
    return { horizon: h, items: [...result.items], source: base }
  }
  function present(set: Collection, preferred?: Opportunity) {
    source.value = set.source
    horizon.value = set.horizon
    pick.value = memory.recall(set.horizon, set.items, preferred)
    shown.value = set
  }
  async function group(h: Horizon) {
    const controller = request()
    horizon.value = h
    info.value = pick.value = null
    shown.value = undefined
    busy.value = true
    try {
      const base = source.value ?? context()
      if (!base) throw Error('The sky is still preparing. Try again shortly.')
      if (current.value && !current.value.eclipse && route.value?.horizon === h)
        present(route.value, current.value)
      else present(await search(base, h, controller.signal))
    } catch (e) {
      fail(e, controller)
    } finally {
      end(controller)
    }
  }
  function open() {
    isOpen = true
    memory.clear()
    cancel()
    error.value = ''
    info.value = null
    expanded.value = false
    const entry = prepared
    prepared = undefined
    if (entry) {
      present(entry.set, entry.item)
      if (entry.item.eclipse) eclipses(entry.item)
      else if (entry.about) info.value = pick.value
    } else if (current.value && route.value) {
      present(route.value, current.value)
      if (current.value.eclipse) eclipses(current.value)
    } else {
      source.value = context()
      void group('night')
    }
  }
  function dismiss() {
    isOpen = false
    releasePreview()
    lunar.value = undefined
    memory.clear()
    cancel()
    info.value = pick.value = null
    shown.value = undefined
    source.value = null
  }
  function reveal(set: Collection, item: Opportunity, about = false) {
    prepared = { set, item, about }
    host.show()
  }
  function about() {
    if (current.value && route.value) reveal(route.value, current.value, true)
  }
  function preview(item: Opportunity) {
    pick.value = item
    memory.choose(horizon.value, item)
  }
  function details(item: Opportunity | null) {
    info.value = item
  }
  function go(set: Collection, item: Opportunity, play = false, random = false, enable = false) {
    if (item.eclipse?.legacy && !lunar.value) {
      if (isOpen) eclipses(item)
      else reveal(set, item)
      return
    }
    if (same(current.value, item) && !item.eclipse) {
      expanded.value = false
      host.close()
      if (play && !random && app.watchState.value !== 'watching') app.watchOpportunity()
      return
    }
    const { view, fold } = item.eclipse ? { view: item.view, fold: false } : fit(item)
    const destination = { ...item, view }
    const keep = expanded.value && !isOpen && !random
    const first = isOpen || !current.value || random
    // Freeze the launch order independently of the strip's presentation.
    // Returning through Browse must not restore the ranking from the worker.
    const sequence =
      !isOpen && route.value === set && !random
        ? stops.value
        : itinerary(
            set.items.map((o) =>
              o.id === item.id ? item : shown.value === set ? openingFor(o) : o,
            ),
            set.horizon,
            shown.value === set ? mode.value : 'photos',
          )
    host.visit(destination, set.source, play, () => {
      // Hold this collection independently of browsing another horizon.
      // The observer owns the sole return bookmark, even across switches.
      route.value = set
      stops.value = sequence
      previousFamily = item.family
      history = [...history.filter((id) => id !== item.id).slice(-15), item.id]
      engine.recordVisit(item)
      expanded.value = keep
      folded.value = first && fold
      surprised.value = random
      if (enable)
        void nextTick(() => {
          if (same(current.value, item)) app.enableSubject()
        })
    })
  }
  function visit(item: Opportunity, play = false) {
    if (surprising.value) cancel()
    const set = isOpen ? shown.value : route.value
    if (set) go(set, item, play)
  }
  function enableSubject(item: Opportunity) {
    if (same(current.value, item)) app.enableSubject()
    else if (shown.value) go(shown.value, item, false, false, true)
  }
  async function shuffle() {
    if (surprising.value) return
    const base = source.value ?? context()
    if (!base) return
    const controller = request()
    surprising.value = true
    const local = localOnly.value
    try {
      const sets: Collection[] = []
      for (const h of (local
        ? ['night', 'year', 'highlights']
        : ['night', 'year', 'world', 'highlights']) as Horizon[]) {
        sets.push(
          shown.value?.horizon === h ? shown.value : await search(base, h, controller.signal),
        )
      }
      const pool = sets.flatMap((set) => set.items).filter((o) => o.id !== current.value?.id)
      const chosen = surprise(pool, {
        seed: discoverySeed,
        recent: history,
        ...(previousFamily && { previousFamily }),
        ...(local ? { site: base.request.site } : { balanceAt: base.request.site }),
      })
      const set = sets.find((s) => chosen && s.items.includes(chosen))
      if (!chosen || !set)
        throw Error('No visible opportunities in this search. Try another date or location.')
      if (pending === controller) go(set, chosen, false, true)
    } catch (e) {
      fail(e, controller)
    } finally {
      end(controller)
    }
  }
  watch(current, (item, _, cleanup) => {
    if (item?.eclipse) return // The observation camera follows this disk at the displayed time.
    if (item) {
      // Refit the opening for Reset and Replay. A visitor who has already
      // moved the camera keeps their own framing through a rotation.
      function resize() {
        if (!item || current.value !== item) return
        const before = item.view
        const { view: next } = fit(item)
        if (
          !app.inspection.inspecting &&
          app.view.azimuth === before.azimuth &&
          app.view.altitude === before.altitude &&
          app.view.fov === before.fov
        )
          Object.assign(app.view, next)
        current.value = { ...item, view: next }
      }
      window.addEventListener('resize', resize)
      cleanup(() => window.removeEventListener('resize', resize))
      return
    }
    cancel()
    route.value = undefined
    stops.value = []
    expanded.value = folded.value = surprised.value = false
  })
  function pauseSearch() {
    if (pending) cancel()
  }
  onScopeDispose(() => {
    cancel()
    engine.dispose()
  })
  return reactive({
    current,
    lunar,
    eclipses,
    backFromEclipses,
    previewPlace,
    borrowPreview,
    releasePreview,
    disabledReason,
    missingFor,
    openingFor,
    enableSubject,
    useOriginal: (item: Opportunity, yes: boolean) => memory.useOriginal(horizon.value, item, yes),
    saveScroll: memory.saveScroll,
    scroll: memory.scroll,
    chain,
    visitHorizon,
    horizon,
    items,
    pick,
    info,
    mode,
    browseMode,
    busy,
    error,
    surprising,
    localOnly,
    surprised,
    expanded,
    folded,
    place: computed(
      () => source.value?.request.place ?? route.value?.source.request.place ?? app.travel.place,
    ),
    utcMs: computed(() => source.value?.request.utcMs ?? app.travel.utcMs),
    utcNow: computed(() => app.travel.utcMs),
    watching: computed(() => app.watchState.value === 'watching'),
    finished: computed(() => app.watchState.value === 'finished'),
    watch: app.watchOpportunity,
    show: host.show,
    close: host.close,
    leave: host.leave,
    about,
    context,
    reveal,
    open,
    dismiss,
    group,
    retry: () => group(horizon.value),
    preview,
    details,
    visit,
    visitFound: go,
    surprise: shuffle,
    pauseSearch,
  })
}
