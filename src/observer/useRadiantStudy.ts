import {
  computed,
  inject,
  provide,
  ref,
  shallowRef,
  reactive,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue'
import { flightObserver } from '../simulation/flights/observer'
import { observeAt } from '../astronomy/observation'
import { streamSky } from './entries'
import type { Horizontal } from '../astronomy/frames'
import type { Environment } from '../simulation/visibility/environment'
import type { FlightInspection } from './useFlightInspection'
import type { View } from './view'
import { regionAt } from './celestialTargets'
import { fitSky, flightTrace, separation } from './celestialGeometry'

const key: InjectionKey<ReturnType<typeof createStudy>> = Symbol('radiantStudy')

interface Dependencies {
  canvas: Ref<HTMLCanvasElement | null>
  env: Ref<Environment | null>
  view: View
  inspection: FlightInspection
  figure: () => readonly Horizontal[]
  pause: (time: number) => void
  invalidate: () => void
}
function createStudy({ canvas, env, view, inspection, pause, invalidate, figure }: Dependencies) {
  const parked = shallowRef<{ camera: View; follow: boolean; time: number } | null>(null)
  const partial = ref(false)
  const active = computed(() => !!parked.value)
  const radiant = computed(() => {
    const sky = env.value?.sky
    // The comparison is paused. Measure the flight offset at its exact
    // cursor, even if the regular dashboard last sampled a whole second.
    if (!sky) return null
    const sample =
      active.value && sky.utcMs !== inspection.utcMs
        ? observeAt({ site: sky.site, epochUtcMs: inspection.utcMs }, 0, sky.shower)
        : sky
    return streamSky(sample, sky.shower, inspection.selected?.populationId).radiant
  })
  const region = computed(() => {
    const p = inspection.reading
    if (!p || !env.value) return null
    const c = regionAt(env.value, p)
    return { name: c.name, distance: radiant.value ? separation(p, radiant.value) : null }
  })
  const geometry = computed(() => {
    const s = inspection.subject
    if (!env.value || !s || !radiant.value || inspection.activeBlocked || !s.light.peak) return null
    const observer = flightObserver(env.value.sky.site)
    const arc = flightTrace(s, observer)
    if (!arc) return null
    const peak = observer.measureSolution(s, s.peakMs)
    return {
      arc: { ...arc, radiant: radiant.value },
      peakRegion: peak ? regionAt(env.value, peak).name : null,
      sourceOffset: separation(arc.direction, radiant.value),
      radiantRegion: regionAt(env.value, radiant.value).name,
    }
  })
  const trace = computed(() => (active.value ? (geometry.value?.arc ?? null) : null))
  function frame() {
    const arc = trace.value,
      r = radiant.value,
      surface = canvas.value
    if (!arc || !r || !surface) return
    const { clientWidth: w, clientHeight: h } = surface
    const rays = [r, arc.direction, arc.start, arc.end]
    const fit = (points: readonly Horizontal[]) =>
      fitSky(points, w, h, Math.min(0.32, Math.max(0.13, (w < 560 ? 113 : 75) / h)), 0.12)
    const wide = fit([...rays, ...figure()])
    // A shower figure may be very extended, low or on the opposite side
    // of the zenith. Keep the flight and the actual radiant in priority.
    const f = wide && !wide.partial ? wide : fit(rays)
    if (f) Object.assign(view, f.view)
    partial.value = !f || f.partial
  }
  function open() {
    if (!geometry.value || active.value) return
    const time = inspection.utcMs
    parked.value = { camera: { ...view }, follow: inspection.follow, time }
    inspection.follow = false
    pause(time)
    frame()
    invalidate()
  }
  function close() {
    const previous = parked.value
    if (!previous) return
    parked.value = null
    pause(previous.time)
    inspection.follow = previous.follow
    Object.assign(view, previous.camera)
    invalidate()
  }
  watch(
    () => inspection.selected?.id,
    () => {
      parked.value = null
    },
  )
  watch(
    () => inspection.activeBlocked,
    (blocked) => {
      if (blocked && active.value) close()
    },
  )
  return reactive({
    active,
    open,
    close,
    frame,
    geometry,
    trace,
    partial,
    region,
    shower: computed(() => env.value?.sky.shower.name),
  })
}
export function provideRadiantStudy(bridge: Dependencies) {
  const r = createStudy(bridge)
  provide(key, r)
  return r
}
export function useRadiantStudy() {
  return inject(key)!
}
