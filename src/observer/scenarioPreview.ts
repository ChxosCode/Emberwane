import { onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import { releaseLandscape } from '../renderer/skyAssets'
import { resolveScenario, type Scenario, type ScenarioOpening } from '../scenarios'
import type { AuthoredSky } from './authoredSky'
import { Playback } from './playback'
import { openingLayers, prepareOpening } from './scenarioActivation'
import { createSkyBuffer } from './skyBuffer'
import { createSkyService } from './skyService'
import type { Terrain } from './terrain'
import { withAurora } from './useAurora'
import type { useObserver } from './useObserver'
import type { PreviewRect } from './view'

export type Observer = ReturnType<typeof useObserver>

// The surface is borrowed, never the live observation. No clock, worker,
// links, inspection, or checkpoint state crosses the preview boundary.
export function useScenarioPreview(
  app: Observer,
  source: Scenario,
  end?: () => number | undefined,
) {
  const view = reactive({ ...source.opening.view })
  const rect = shallowRef<PreviewRect>()
  const playing = ref(false)
  const cursor = ref(0)
  const rate = ref(source.opening.rate)
  const pending = ref('')
  const error = ref('')
  const ready = ref(false)
  const prepared = shallowRef<{ authored: AuthoredSky; terrain: Terrain }>()
  const clock = new Playback(performance.now())
  let base = 0
  let stop: (() => void) | undefined
  let invalidate: (() => void) | undefined

  function pause() {
    const now = performance.now()
    clock.seek(clock.presentedSeconds, now)
    clock.setTransport(false, rate.value, now)
    playing.value = false
    invalidate?.()
  }
  function seek(utcMs: number, play = false) {
    const now = performance.now()
    base = utcMs
    clock.release('numerical', now)
    clock.seek(0, now)
    clock.setTransport(play, rate.value, now)
    playing.value = play
    cursor.value = utcMs
    invalidate?.()
  }
  function toggle() {
    if (playing.value) return pause()
    clock.setTransport(true, rate.value, performance.now())
    playing.value = true
    invalidate?.()
  }
  function stopPreview() {
    stop?.()
    stop = undefined
    invalidate = undefined
    prepared.value = undefined
    ready.value = false
    pending.value = ''
    playing.value = false
  }
  function hide() {
    clock.hold('hidden', performance.now())
  }
  function visibility() {
    if (document.hidden) hide()
    else {
      clock.release('hidden', performance.now())
      invalidate?.()
    }
  }
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', visibility)
  document.addEventListener('visibilitychange', visibility)
  onScopeDispose(() => {
    stopPreview()
    window.removeEventListener('pagehide', hide)
    window.removeEventListener('pageshow', visibility)
    document.removeEventListener('visibilitychange', visibility)
  })
  watch([view, rect], () => invalidate?.())

  async function start(opening: ScenarioOpening) {
    stopPreview()
    error.value = ''
    pending.value = 'Preparing preview…'
    const request = new AbortController()
    const { signal } = request
    let release: (() => void) | undefined
    stop = () => {
      request.abort()
      release?.()
    }
    function failed(cause: unknown) {
      if (signal.aborted) return
      stopPreview()
      error.value = cause instanceof Error ? cause.message : 'Unable to preview this sky.'
    }
    try {
      const destination = resolveScenario({ ...source, opening })
      if (!destination.ok) throw Error(destination.issues[0]?.message ?? 'Check the opening.')
      const { sky, presentation, aurora } = destination.scenario
      const resources = app.previewResources()
      const { renderer } = resources
      const display = withAurora(aurora, app.auroraUI.quality)
      rate.value = opening.rate
      Object.assign(view, opening.view)
      seek(destination.resolved.openingUtcMs)
      await prepareOpening(destination, {
        ...resources,
        signal,
        // The preview buffer handles the first and all subsequent seconds.
        coverageTime: async () => null,
        progress: (count, total) => {
          pending.value = 'Preparing meteors · ' + count + ' of ' + total
        },
        present(layers, assets) {
          signal.throwIfAborted()
          if (app.graphics.value.stage !== 'ready') throw Error('Graphics interrupted.')
          const service = createSkyService()
          const buffer = createSkyBuffer(service, resources.invalidate)
          const numerical = sky.model !== 'empirical' && presentation.flights
          if (numerical) service.configure(layers.config)
          const change = assets && renderer.stageLandscape(assets)
          let verified = false
          let samples: ReturnType<typeof openingLayers> | undefined
          invalidate = resources.invalidate
          const timing = watch(buffer.timing, (phase) => {
            if (phase === 'stalled') resources.invalidate()
          })
          release = () => {
            timing()
            buffer.reset()
            service.close()
            change?.rollback()
            if (assets) releaseLandscape(assets)
            resources.setFrame()
          }
          prepared.value = { authored: layers.controls.authored!, terrain: layers.config.terrain! }
          resources.setFrame(() => {
            if (signal.aborted || !rect.value) return
            try {
              const now = performance.now()
              const stopAt = end?.()
              const elapsed = Math.min(
                clock.seconds(now),
                stopAt === undefined ? Infinity : (stopAt - base) / 1000,
              )
              const instant = base + elapsed * 1000
              const motions =
                numerical && !(playing.value && rate.value > 1)
                  ? buffer.read(instant, sky.minimumMg, playing.value)
                  : []
              if (!motions) {
                if (buffer.failed() || buffer.timing.value === 'stalled')
                  throw Error('Preview trajectories are unavailable. Retry or return to the sky.')
                clock.hold('numerical', now)
                pending.value = 'Preparing preview trajectories…'
                return
              }
              const survey = resources.prepareSurvey(presentation.milkyWay)
              // A crop may use the same instant as a numerical exposure.
              // Keep its private light and weather caches out of the rehearsal.
              if (verified && !playing.value && app.thumbnails.needed) {
                const terrain = layers.config.terrain!
                const events = layers.controls.authored!
                app.thumbnails.sample(events, sky.site, terrain, (sampleTime, view, rect) => {
                  samples ??= openingLayers(destination, terrain, events, layers.weather)
                  samples.paint(renderer, false, false, app.environmentalFlashes.value, display, {
                    instant: sampleTime,
                    view,
                    rect,
                    playing: false,
                    rate: 1,
                    motions: [],
                    thumbnail: true,
                  })
                })
              }
              const env = layers.paint(
                renderer,
                app.stars.twinklingFor(presentation.twinkling),
                app.scenery.grassMotionFor(sky.landscapeId, presentation.grassMotion),
                app.environmentalFlashes.value,
                display,
                {
                  instant,
                  view,
                  rect: rect.value,
                  playing: playing.value,
                  rate: rate.value,
                  motions,
                },
                resources.previewDisks,
              )
              resources.moon(env, renderer)
              if (!verified) {
                renderer.verifyOpeningFrame()
                verified = true
                if (app.thumbnails.needed) invalidate?.()
              }
              if (signal.aborted) return
              ready.value = true
              pending.value = ''
              clock.present(elapsed)
              if (stopAt !== undefined && instant >= stopAt && playing.value) pause()
              clock.release('numerical', performance.now())
              if (!playing.value || Math.floor(instant / 100) !== Math.floor(cursor.value / 100))
                cursor.value = instant
              const blend = resources.surveyPresented(presentation.milkyWay, survey)
              if (clock.running || blend) invalidate?.()
            } catch (cause) {
              failed(cause)
            }
          })
        },
      })
    } catch (cause) {
      failed(cause)
    }
  }
  return {
    view,
    rect,
    playing,
    rate,
    pending,
    error,
    ready,
    prepared,
    cursor,
    start,
    stop: stopPreview,
    pause,
    seek,
    toggle,
  }
}
