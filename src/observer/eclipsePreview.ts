import {
  computed,
  effectScope,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type EffectScope,
  type Ref,
} from 'vue'
import type { Opportunity, Viewport } from '../opportunities/types'
import { visitSky, type GuideSource } from '../opportunities/visit'
import { eclipseAim, eclipseRect } from './lunarVisit'
import { captureObservation } from './scenarioCapture'
import { useScenarioPreview, type Observer } from './scenarioPreview'

// One temporary renderer lease per destination. Dragging the clock updates
// the held frame in place, without installing the sky or restarting assets.
export function useEclipsePreview(
  app: Observer,
  source: GuideSource,
  selected: Readonly<Ref<Opportunity | undefined>>,
  instant: Readonly<Ref<number>>,
  close: Readonly<Ref<boolean>>,
  panel: Readonly<Ref<HTMLElement | null>>,
) {
  const session = shallowRef<ReturnType<typeof useScenarioPreview>>()
  const failure = ref('')
  const retry = ref(0)
  let scope: EffectScope | undefined
  const viewport = shallowRef<Viewport>({ width: innerWidth, height: innerHeight })
  const framing = computed(() => {
    const current = selected.value
    return current && eclipseAim(current, instant.value, close.value, viewport.value)
  })
  function resize() {
    const box = panel.value?.getBoundingClientRect()
    const width = innerWidth
    const beside = box && box.right < width - 108
    // A narrow preview uses the area visible above the sheet, so that
    // changes in both the landscape and the disk can be seen together.
    const height =
      box && !beside ? Math.min(innerHeight, Math.max(160, Math.round(box.top))) : innerHeight
    viewport.value = {
      width,
      height,
      insets: { top: 54, bottom: 14, left: beside ? box.right + 8 : 12, right: 12 },
    }
  }
  const observer = new ResizeObserver(resize)
  watch(
    panel,
    (el) => {
      observer.disconnect()
      if (el) observer.observe(el)
      resize()
    },
    { flush: 'post', immediate: true },
  )
  window.addEventListener('resize', resize)
  function release() {
    scope?.stop()
    scope = undefined
    session.value = undefined
  }
  onScopeDispose(() => {
    release()
    observer.disconnect()
    window.removeEventListener('resize', resize)
  })
  function sync() {
    const engine = session.value
    if (!engine || !framing.value) return
    if (!selected.value) return
    Object.assign(engine.view, framing.value)
    engine.rect.value = eclipseRect(selected.value, instant.value, framing.value, viewport.value)
    if (engine.cursor.value !== instant.value) engine.seek(instant.value)
  }
  watch([instant, framing, viewport], sync)
  watch(
    [selected, () => app.graphics.value.stage, retry],
    ([item, stage]) => {
      release()
      failure.value = ''
      if (!item || stage !== 'ready') return
      const sky = visitSky(item, source)
      const capture = captureObservation(
        sky,
        sky,
        {
          spectral: sky.spectral,
          optics: sky.optics,
          ...(item.origin === 'local'
            ? source.display
            : {
                appearance: 'natural' as const,
                milkyWay: true,
                planets: true,
                twinkling: null,
                grassMotion: null,
              }),
        },
        undefined,
        sky.authored?.definitions,
        sky.aurora,
        sky.clouds,
      )
      if (!capture.ok) {
        failure.value = capture.message
        return
      }
      scope = effectScope()
      const engine = scope.run(() => useScenarioPreview(app, capture.scenario))!
      session.value = engine
      void engine.start(capture.scenario.opening)
      sync()
    },
    { immediate: true, flush: 'post' },
  )
  return {
    release,
    framing,
    retry: () => retry.value++,
    ready: computed(() => !!session.value?.ready.value && !session.value.pending.value),
    error: computed(() => failure.value || session.value?.error.value || ''),
  }
}
