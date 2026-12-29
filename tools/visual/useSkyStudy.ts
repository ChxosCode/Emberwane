import {
  computed,
  defineComponent,
  inject,
  nextTick,
  onBeforeUnmount,
  provide,
  reactive,
  shallowReactive,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue'
import type { LandscapeId } from '../../src/landscapes/registry'
import { examples } from '../../src/observer/examples'
import { useGalaxy } from '../../src/observer/useGalaxy'
import { useLunarSurface } from '../../src/observer/useLunarSurface'
import { useObserver } from '../../src/observer/useObserver'
import type { View } from '../../src/observer/view'
import type { Conditions } from '../../src/simulation/visibility/environment'
import type { ObserverSite } from '../../src/astronomy/earth'
import type { AuroraDisplay } from '../../src/renderer/aurora'
import { onTime } from './studyTime'
import { createReplay, speeds } from './aurora/transport'
// A child can read the observer's injected texture controls. The viewer
// waits for the real map and survey before exposing a shot for comparison.
interface Maps {
  lunar: ReturnType<typeof useLunarSurface>
  galaxy: ReturnType<typeof useGalaxy>
}
const mapsKey: InjectionKey<Ref<Maps | undefined>> = Symbol('study-maps')
export const LunarStatus = defineComponent({
  setup() {
    const maps = inject(mapsKey)!
    maps.value = { lunar: useLunarSurface(), galaxy: useGalaxy() }
    return () => null
  },
})

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

// The dedicated Vite plugin adds these two hooks only in this build.
interface StudyHooks {
  invalidateStudy(): void
  holdStudyAt(utcMs: number | null): void
}

interface Shot {
  id: string
  startUtcMs: number
  view: Readonly<View>
}
interface Programme<S extends Shot, T extends object> {
  scenes: readonly S[]
  initial: S
  /** Restore a deep-linked opening even when its model has a different canonical date. */
  resetToInitial?: boolean
  /** A study can open on a measured instant, independent of ordinary replay. */
  awaitFlight?: (scene: S) => boolean
  openingUtc?: (scene: S, settings: T) => number | undefined
  /** Limit a study backed by a finite set of sightlines to its sampled UTC range. */
  endUtc?: (scene: S) => number
  replayAtRate?: boolean
  rates?: readonly number[]
  siteOf: (shot: S) => ObserverSite
  scenario: (shot: S) => Parameters<ReturnType<typeof useObserver>['activateScenario']>[0]
  settings: (shot: S, previous?: T) => T
  configure: (shot: S, settings: T) => AuroraDisplay | null
}

// Comparison viewers use the same observation, transport and asset gates.
// Each supplies its own immutable shots and local (never persisted) controls.
export function useSkyStudy<S extends Shot, T extends object>(
  canvas: Ref<HTMLCanvasElement | null>,
  programme: Programme<S, T>,
) {
  const { initial, scenes, siteOf } = programme
  const sky = useObserver(canvas, false, {
    originalAtmosphere: true,
    shower: examples.watch.shower,
    seed: examples.watch.seed,
    observation: { site: siteOf(initial), epochUtcMs: initial.startUtcMs },
    view: initial.view,
    playing: false,
  }) as ReturnType<typeof useObserver> & StudyHooks
  const maps = shallowRef<Maps>()
  provide(mapsKey, maps)
  const scene = shallowRef<S>(initial)
  const settings = shallowReactive(programme.settings(initial))
  const utcMs = ref(initial.startUtcMs)
  const elapsedMs = computed(() => Math.max(0, utcMs.value - scene.value.startUtcMs))
  const active = ref(false)
  const opening = ref(false)
  const failed = ref('')
  const playback = createReplay(programme.replayAtRate)
  const replaying = ref(false)
  let retryScene: S | undefined
  let disposed = false

  // A long seek or a move to a different hemisphere can hide the Moon
  // before its texture arrives. The renderer only uploads it on a visible
  // lunar frame, so waiting on a hidden map would lock out the next seek.
  const lunarStatus = computed(() => {
    const state = maps.value?.lunar.status.value
    if (state !== 'loading' && state !== 'fallback') return state
    const env = sky.currentOptics()
    return env?.conditions.moonlight && env.moon.altitudeDeg >= -env.moon.diameterDeg / 2
      ? state
      : 'idle'
  })
  const error = computed(() => {
    if (sky.graphics.value.stage === 'failure')
      return 'Could not draw the sky. Check WebGL 2 and retry.'
    if (sky.graphics.value.stage === 'lost')
      return 'Graphics interrupted. Waiting for the sky to recover.'
    if (failed.value) return failed.value
    if (sky.scenery.failure) return sky.scenery.failureHint || 'The landscape could not load.'
    if (sky.galaxyFallback.value) return 'The Milky Way survey could not load.'
    if (lunarStatus.value === 'fallback') return 'The lunar map could not load.'
    return ''
  })
  const loading = computed(
    () =>
      !active.value ||
      sky.graphics.value.stage !== 'ready' ||
      !!sky.scenery.pending ||
      (programme.awaitFlight?.(scene.value) === true && sky.preparation.value === 'waiting') ||
      sky.galaxyStatus.value === 'loading' ||
      lunarStatus.value === 'loading',
  )
  const busy = computed(() => opening.value || loading.value)
  const ready = computed(() => !busy.value && !error.value)

  // The displayed time includes fractional milliseconds. A slow frame at
  // the end of a paused replay is clamped in draw() before it reaches here.
  const stop = onTime((at) => {
    utcMs.value = at
    if (!playback.active) return
    const rate = playback.sample(elapsedMs.value)
    if (rate !== null) sky.rate.value = rate
    replaying.value = playback.active
  })
  function cancelReplay() {
    sky.holdStudyAt(null)
    const rate = playback.cancel()
    if (rate !== null) sky.rate.value = rate
    replaying.value = false
  }
  function endUtc() {
    return programme.endUtc?.(scene.value) ?? null
  }
  function limit(offset: number) {
    const start = scene.value.startUtcMs
    return Math.min(endUtc() ?? Infinity, start + Math.max(0, offset))
  }
  function seek(offset: number) {
    if (!ready.value || !Number.isFinite(offset)) return
    cancelReplay()
    const target = limit(offset)
    sky.seekFlight(target)
    utcMs.value = target
  }
  function play() {
    const end = endUtc()
    if (end !== null && utcMs.value >= end) seek(0)
    sky.holdStudyAt(end)
    sky.playing.value = true
  }
  function toggle() {
    if (!ready.value) return
    cancelReplay()
    if (sky.playing.value) sky.seekFlight(utcMs.value)
    else play()
  }
  function setRate(rate: number) {
    if (!ready.value || playback.active || !(programme.rates ?? speeds).includes(rate)) return
    sky.rate.value = rate
  }
  function replay() {
    startReplay(elapsedMs.value, sky.playing.value)
  }
  function replayWindow(fromMs: number, toMs: number, temporaryRate?: number) {
    if (temporaryRate !== undefined && !(Number.isFinite(temporaryRate) && temporaryRate > 0))
      return
    const to = endUtc() === null ? toMs : limit(toMs) - scene.value.startUtcMs
    if (Number.isFinite(fromMs) && Number.isFinite(toMs) && fromMs >= 0 && to > fromMs)
      startReplay(to, false, fromMs, temporaryRate)
  }
  function startReplay(endMs: number, resume: boolean, fromMs?: number, temporaryRate?: number) {
    if (!ready.value) return
    const interval = playback.start(endMs, resume, sky.rate.value)
    if (!interval) return
    replaying.value = true
    if (temporaryRate !== undefined) sky.rate.value = temporaryRate
    else if (!programme.replayAtRate) sky.rate.value = 1
    const start = scene.value.startUtcMs
    sky.holdStudyAt(interval.pauseAtMs === null ? endUtc() : start + interval.pauseAtMs)
    // seekFlight's autoplay path needs an inspected solution. Pause the
    // observation for the seek, then resume after the transport watcher
    // has seen that pause, including a replay requested while already live.
    sky.seekFlight(start + (fromMs ?? interval.fromMs))
    void nextTick(() => {
      if (!disposed && playback.active) sky.playing.value = true
    })
  }
  function configureScene(s: S, values: T) {
    sky.aurora.value = programme.configure(s, values)
  }
  function redraw() {
    configureScene(scene.value, settings)
    sky.invalidateStudy()
  }
  watch([settings, scene], redraw, { immediate: true })

  async function waitForSky(insideOpening: boolean) {
    const start = performance.now()
    await nextTick()
    do {
      await frame()
      if (disposed || error.value) throw Error(error.value || 'The viewer closed.')
      if (performance.now() - start > 45000) throw Error('The sky is still loading.')
    } while (loading.value || (!insideOpening && opening.value))
    await frame()
    if (error.value) throw Error(error.value)
  }
  const settle = () => waitForSky(false)

  async function select(id: S['id']) {
    const next = scenes.find((s) => s.id === id)
    if (!next) throw Error('Unknown study scene.')
    return openShot(next)
  }

  // A research observer can move to a site outside the original shots.
  // Retry the exact request, including its UTC, conditions and framing.
  async function openShot(next: S) {
    if (opening.value || !sky.ready.value) return
    const autoplay = active.value ? sky.playing.value : !sky.scenery.reducedMotion
    cancelReplay()
    opening.value = true
    failed.value = ''
    retryScene = next
    try {
      // Activation constructs and validates the same observation as a file
      // open, without mounting the library or registering any checkpoint.
      const reference = programme.settings(next, settings)
      configureScene(next, reference)
      const opened = await sky.activateScenario(programme.scenario(next))
      if (!opened.ok) {
        failed.value = opened.message || 'The selected sky could not open.'
        return
      }
      scene.value = next
      utcMs.value = next.startUtcMs
      Object.assign(settings, reference)
      active.value = true
      retryScene = undefined
      // Keep controls locked until the new scene is fully lit. Otherwise
      // a viewer's first pause can be undone by the pending autoplay.
      await waitForSky(true)
      const target = programme.openingUtc?.(next, settings)
      if (target !== undefined && !disposed) {
        // Seek after activation so neither its saved camera nor autoplay
        // can replace this first paused frame before the controls appear.
        const openingTime = limit(target - next.startUtcMs)
        sky.seekFlight(openingTime)
        utcMs.value = openingTime
        await waitForSky(true)
      } else if (autoplay && !disposed) play()
    } catch (cause) {
      if (!error.value)
        failed.value = cause instanceof Error ? cause.message : 'The selected sky could not load.'
    } finally {
      if (retryScene !== undefined && !disposed) redraw()
      opening.value = false
    }
  }
  async function setLandscape(id: LandscapeId) {
    if (!ready.value || sky.scenery.id === id) return
    sky.scenery.switchTo(id)
    await settle().catch(() => {
      if (!error.value) failed.value = 'The landscape is still loading.'
    })
  }
  function resetView() {
    Object.assign(sky.view, scene.value.view)
  }
  function retry() {
    failed.value = ''
    if (sky.graphics.value.stage !== 'ready') return sky.retryGraphics()
    if (sky.scenery.failure) return sky.scenery.retry()
    if (sky.galaxyFallback.value) return maps.value?.galaxy.retry()
    if (lunarStatus.value === 'fallback') return maps.value?.lunar.retry()
    return openShot(retryScene ?? scene.value)
  }
  watch(sky.ready, (loaded) => {
    // A deep link may open a different site and time with the same model ID.
    if (loaded && !active.value) void openShot(initial)
  })

  const study = reactive({
    scene,
    starCatalog: () => sky.recovery.catalog,
    conditions: () => sky.conditions.value,
    setConditions(
      patch: Partial<Pick<Conditions, 'extinction' | 'skyMag' | 'sunlight' | 'moonlight'>>,
    ) {
      sky.conditions.value = { ...sky.conditions.value, ...patch }
    },
    settings,
    rate: computed(() => sky.rate.value),
    setRate,
    playing: sky.playing,
    view: sky.view,
    terrain: sky.terrain,
    clouds: sky.clouds,
    sunlight: computed(() => sky.conditions.value.sunlight),
    moonlight: computed(() => sky.conditions.value.moonlight),
    setSource(key: 'sunlight' | 'moonlight', on: boolean) {
      sky.conditions.value = { ...sky.conditions.value, [key]: on }
    },
    landscape: computed(() => sky.scenery.id),
    canvasKey: sky.canvasKey,
    ready,
    busy,
    error,
    utcMs,
    elapsedMs,
    replaying,
    select,
    openShot,
    setLandscape,
    toggle,
    replay,
    replayWindow,
    seek,
    resetView,
    reset: () =>
      programme.resetToInitial && scene.value.id === initial.id
        ? openShot(initial)
        : select(scene.value.id),
    retry,
    redraw,
    settle,
  })
  onBeforeUnmount(() => {
    disposed = true
    stop()
  })
  return study
}
