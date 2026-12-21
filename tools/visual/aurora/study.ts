import {
  computed,
  defineComponent,
  inject,
  nextTick,
  onBeforeUnmount,
  provide,
  reactive,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue'
import type { LandscapeId } from '../../../src/landscapes/registry'
import { examples } from '../../../src/observer/examples'
import { useGalaxy } from '../../../src/observer/useGalaxy'
import { useLunarSurface } from '../../../src/observer/useLunarSurface'
import { useObserver } from '../../../src/observer/useObserver'
import { configure, legacy, onTime, studyAurora } from './bridge'
import { referenceSettings, scenes, siteOf, studyScenario, type StudyScene } from './scenes'
import type { Settings, SceneId } from './settings'
import { createReplay, speeds } from './transport'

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

export function useStudy(canvas: Ref<HTMLCanvasElement | null>) {
  const initial = scenes.find((s) => s.id === (legacy ? 'AU02' : 'AF02'))!
  const sky = useObserver(canvas, false, {
    shower: examples.watch.shower,
    seed: examples.watch.seed,
    observation: { site: siteOf(initial), epochUtcMs: initial.startUtcMs },
    view: initial.view,
    playing: false,
  }) as ReturnType<typeof useObserver> & StudyHooks
  const maps = shallowRef<Maps>()
  provide(mapsKey, maps)
  const scene = shallowRef(initial)
  const settings = reactive(referenceSettings(initial, legacy ? 'B' : 'F'))
  const utcMs = ref(initial.startUtcMs)
  const elapsedMs = computed(() => Math.max(0, utcMs.value - scene.value.startUtcMs))
  const active = ref(false)
  const opening = ref(false)
  const failed = ref('')
  const playback = createReplay()
  const replaying = ref(false)
  let retryScene: SceneId | undefined
  let disposed = false

  const error = computed(() => {
    if (sky.graphics.value.stage === 'failure')
      return 'Could not draw the sky. Check WebGL 2 and retry.'
    if (sky.graphics.value.stage === 'lost')
      return 'Graphics interrupted. Waiting for the sky to recover.'
    if (failed.value) return failed.value
    if (sky.scenery.failure) return sky.scenery.failureHint || 'The landscape could not load.'
    if (sky.galaxyFallback.value) return 'The Milky Way survey could not load.'
    if (maps.value?.lunar.status.value === 'fallback') return 'The lunar map could not load.'
    return ''
  })
  const loading = computed(
    () =>
      !active.value ||
      sky.graphics.value.stage !== 'ready' ||
      !!sky.scenery.pending ||
      sky.galaxyStatus.value === 'loading' ||
      maps.value?.lunar.status.value === 'loading',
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
  function seek(offset: number) {
    if (!ready.value || !Number.isFinite(offset)) return
    cancelReplay()
    const target = scene.value.startUtcMs + Math.max(0, offset)
    sky.seekFlight(target)
    utcMs.value = target
  }
  function toggle() {
    if (!ready.value) return
    cancelReplay()
    if (sky.playing.value) sky.seekFlight(utcMs.value)
    else sky.playing.value = true
  }
  function setRate(rate: number) {
    if (!ready.value || playback.active || !speeds.includes(rate)) return
    sky.rate.value = rate
  }
  function replay() {
    if (!ready.value) return
    const interval = playback.start(elapsedMs.value, sky.playing.value, sky.rate.value)
    if (!interval) return
    replaying.value = true
    sky.rate.value = 1
    const start = scene.value.startUtcMs
    sky.holdStudyAt(interval.pauseAtMs === null ? null : start + interval.pauseAtMs)
    // seekFlight's autoplay path needs an inspected solution. Pause the
    // observation for the seek, then resume after the transport watcher
    // has seen that pause, including a replay requested while already live.
    sky.seekFlight(start + interval.fromMs)
    void nextTick(() => {
      if (!disposed && playback.active) sky.playing.value = true
    })
  }
  function configureScene(s: StudyScene, values: Settings) {
    configure({
      scene: s.id,
      settings: { ...values },
      anchor: siteOf(s),
      azimuth: s.view.azimuth,
      startUtcMs: s.startUtcMs,
    })
    sky.aurora.value = studyAurora()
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

  async function select(id: SceneId) {
    if (opening.value || !sky.ready.value) return
    const next = scenes.find((s) => s.id === id)
    if (!next) throw Error('Unknown study scene.')
    const play = active.value ? sky.playing.value : !sky.scenery.reducedMotion
    cancelReplay()
    opening.value = true
    failed.value = ''
    retryScene = id
    try {
      // Activation constructs and validates the same observation as a file
      // open, without mounting the library or registering any checkpoint.
      const reference = referenceSettings(next, settings.method)
      configureScene(next, reference)
      const opened = await sky.activateScenario(studyScenario(next))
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
      if (play && !disposed) sky.playing.value = true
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
    if (maps.value?.lunar.status.value === 'fallback') return maps.value.lunar.retry()
    return select(retryScene ?? scene.value.id)
  }
  watch(sky.ready, (loaded) => {
    if (loaded) void select(initial.id)
  })

  const study = reactive({
    scene,
    settings,
    rate: computed(() => sky.rate.value),
    setRate,
    playing: sky.playing,
    view: sky.view,
    landscape: computed(() => sky.scenery.id),
    canvasKey: sky.canvasKey,
    ready,
    busy,
    error,
    utcMs,
    elapsedMs,
    replaying,
    select,
    setLandscape,
    toggle,
    replay,
    seek,
    resetView,
    reset: () => select(scene.value.id),
    retry,
    redraw,
    settle,
  })
  window.study = study
  onBeforeUnmount(() => {
    disposed = true
    stop()
    Reflect.deleteProperty(window, 'study')
  })
  return study
}

declare global {
  interface Window {
    study: ReturnType<typeof useStudy>
  }
}
