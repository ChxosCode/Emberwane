import { useCalculationTiming } from './calculationTiming'
import { inject, onBeforeUnmount, provide, shallowReactive, type InjectionKey } from 'vue'
import type { Horizontal } from '../astronomy/frames'
import { defaultLandscape, type LandscapeId } from '../landscapes/registry'
import {
  GraphicsError,
  LandscapeAllocationError,
  releaseLandscape,
  loadLandscape,
  panoramaSource,
  type ActiveQuality,
  type InstalledLandscape,
  type LandscapeAssets,
  type LandscapeQuality,
  type LandscapeTier,
} from '../renderer/skyAssets'
import type { Terrain } from './terrain'
import { createTerrainLoader } from './horizon'
import type { View } from './view'

type Intent = 'navigation' | 'setup' | 'live'
type Commit = () => void
interface Hooks {
  readonly initialId?: LandscapeId
  readonly view: View
  readonly reducedMotion: () => boolean
  readonly meteor: () => Horizontal | null
  readonly terrain: () => Terrain | null
  readonly maxSize: () => number
  /** Only a genuine scene switch supplies new observer terrain. */
  readonly apply: (assets: InstalledLandscape, terrain: Terrain | undefined) => void
  readonly hold: (hold: boolean) => void
  readonly aim: (azimuth: number) => void
}

type LandscapeController = ReturnType<typeof createLandscapeController>
const landscapeKey: InjectionKey<LandscapeController> = Symbol('landscape')

// Only the current request may publish. A stale decode, cancellation or load
// failure leaves the active rendering resources and all observer state intact.
export function createLandscapeController(
  hooks: Hooks,
  load = loadLandscape,
  horizon = createTerrainLoader(),
) {
  const state = shallowReactive({
    id: hooks.initialId ?? defaultLandscape,
    quality: 'auto' as LandscapeQuality,
    requestedQuality: null as LandscapeQuality | null,
    activeQuality: 'compact' as ActiveQuality,
    fallback: false,
    grassMotion: null as boolean | null,
    // An ordinary observation has no suggestion. A scenario can explicitly
    // leave motion automatic (null), independent of the viewer's preference.
    grassMotionSuggestion: undefined as boolean | null | undefined,
    pending: null as LandscapeId | null,
    failure: null as LandscapeId | null,
    failureHint: '',
    intent: 'live' as Intent,
    selectorVisible: false,
  })
  const timing = useCalculationTiming()
  let loading: AbortController | undefined
  let repeat: Commit | undefined
  let holding = false
  // The blocking navigation dialog owns the hold across failed attempts.
  // A live selector stays usable on failure, and setup has its own clock hold.
  function syncHold() {
    const required =
      (state.pending !== null && state.pending !== state.id) ||
      (state.intent === 'navigation' && state.failure !== null)
    if (holding === required) return
    holding = required
    hooks.hold(required)
  }
  function cancel() {
    if (loading || state.failure) horizon.discard()
    loading?.abort()
    loading = undefined
    repeat = undefined
    timing.end()
    state.requestedQuality = null
    state.pending = state.failure = null
    syncHold()
  }
  function failed(error?: unknown) {
    if (!loading) return
    loading.abort()
    loading = undefined
    timing.end()
    state.requestedQuality = null
    state.failure = state.pending
    const issue = error instanceof GraphicsError ? error.issue : null
    state.failureHint =
      issue === 'horizon'
        ? 'The horizon could not be verified.'
        : issue === 'allocation'
          ? 'Insufficient graphics memory. Close other graphics-intensive tabs and retry.'
          : ''
    state.pending = null
    syncHold()
  }
  // Initial graphics creation and device recovery can also choose Compact
  // on allocation failure, without changing the user's preference.
  function installed({ tier, fallback }: LandscapeTier) {
    state.activeQuality = tier
    state.fallback = fallback
  }
  function grassMotionFor(id: LandscapeId, suggestion: boolean | null | undefined) {
    return (
      id === 'open-prairie' && (state.grassMotion ?? suggestion) === true && !hooks.reducedMotion()
    )
  }
  function begin(id: LandscapeId, intent: Intent, commit?: Commit, preference?: LandscapeQuality) {
    const displayOnly = id === state.id
    if (displayOnly && !preference) {
      cancel()
      commit?.()
      return
    }
    if (state.failure && state.failure !== id) horizon.discard()
    loading?.abort()
    const request = (loading = new AbortController())
    state.failure = null
    timing.begin()
    state.pending = id
    state.intent = intent
    const quality = preference ?? state.quality
    state.requestedQuality = quality
    repeat = () => begin(id, intent, commit, preference)
    syncHold()
    async function prepare() {
      let assets: LandscapeAssets | undefined
      let mask = displayOnly ? hooks.terrain() : horizon.load
      try {
        const limit = hooks.maxSize()
        let source = panoramaSource(id, limit, quality)
        // A preference change may resolve to the installed tier. This also
        // keeps a working Compact texture if an attempted upgrade runs out of memory.
        while (!displayOnly || source.tier !== state.activeQuality) {
          assets = await load(id, request.signal, source.image, mask)
          if (request !== loading) {
            releaseLandscape(assets)
            return
          }
          mask = assets.mask
          if (!displayOnly && !mask) throw new GraphicsError('horizon')
          try {
            hooks.apply(
              { ...assets, tier: source.tier, fallback: source.fallback },
              displayOnly ? undefined : (mask ?? undefined),
            )
            break
          } catch (error) {
            if (!(error instanceof LandscapeAllocationError) || source.tier !== 'high') throw error
            releaseLandscape(assets)
            assets = undefined
            source = { ...panoramaSource(id, limit, 'compact'), fallback: true }
            timing.progress()
          }
        }
        installed(source)
      } catch (error) {
        if (assets) releaseLandscape(assets)
        if (request === loading) failed(error)
        return
      }
      timing.end()
      state.id = id
      state.quality = quality
      state.requestedQuality = null
      state.pending = null
      loading = undefined
      repeat = undefined
      try {
        commit?.()
      } finally {
        syncHold()
      }
    }
    void prepare()
  }
  return {
    get phase() {
      return timing.phase.value
    },
    get id() {
      return state.id
    },
    get quality() {
      return state.requestedQuality ?? state.quality
    },
    get activeQuality() {
      return state.activeQuality
    },
    get fallback() {
      return state.fallback
    },
    get reducedMotion() {
      return hooks.reducedMotion()
    },
    get grassMotion() {
      return grassMotionFor(state.id, state.grassMotionSuggestion)
    },
    grassMotionFor,
    get grassMotionSuggestion() {
      return state.grassMotionSuggestion
    },
    setGrassMotionSuggestion(value: boolean | null | undefined) {
      state.grassMotionSuggestion = value
    },
    get grassMotionIntent() {
      return state.grassMotionSuggestion === undefined
        ? state.grassMotion
        : state.grassMotionSuggestion
    },
    setGrassMotion(enabled: boolean) {
      state.grassMotion = enabled
      if (state.grassMotionSuggestion !== undefined) state.grassMotionSuggestion = enabled
    },
    get qualityChange() {
      return state.pending === state.id || state.failure === state.id
    },
    setQuality(quality: LandscapeQuality) {
      if (!holding) begin(state.id, 'live', undefined, quality)
    },
    get pending() {
      return state.pending
    },
    get failure() {
      return state.failure
    },
    get failureHint() {
      return state.failure ? state.failureHint : ''
    },
    get intent() {
      return state.intent
    },
    get terrain() {
      return hooks.terrain()
    },
    get meteor() {
      return hooks.meteor()
    },
    get selectorVisible() {
      return state.selectorVisible
    },
    view: hooks.view,
    aim: hooks.aim,
    setSelectorVisible(visible: boolean) {
      state.selectorVisible = visible
    },
    switchTo(id: LandscapeId, commit?: Commit) {
      begin(id, commit ? 'setup' : 'live', commit)
    },
    navigate(id: LandscapeId, commit: Commit) {
      begin(id, 'navigation', commit)
    },
    retry() {
      if (state.failure || timing.phase.value === 'stalled') repeat?.()
    },
    installed,
    // The scenario transaction already verified the upload and first frame.
    adopt(assets: Pick<InstalledLandscape, 'id' | 'tier' | 'fallback'>) {
      state.id = assets.id
      installed(assets)
    },
    cancel,
    interrupt: failed,
  }
}

export function provideLandscape(hooks: Hooks, horizon: ReturnType<typeof createTerrainLoader>) {
  const controller = createLandscapeController(hooks, loadLandscape, horizon)
  provide(landscapeKey, controller)
  onBeforeUnmount(controller.cancel)
  return controller
}
export function useLandscape() {
  return inject(landscapeKey)!
}
