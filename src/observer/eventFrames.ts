import { type InjectionKey, type Ref } from 'vue'
import type { AppliedMeteor, AuthoredSky } from './authoredSky'
import { flightObserver } from '../simulation/flights/observer'
import { flightDirection } from './inspectionView'
import { obstructionFor, type Terrain } from './terrain'
import type { ObserverSite } from '../astronomy/earth'
import type { PreviewRect, View } from './view'

type Request = { source: AppliedMeteor; peakMs: number; done: (url: string) => void }
export type FrameSampler = (request: Request) => () => void
export const eventFramesKey: InjectionKey<FrameSampler> = Symbol('Meteor thumbnails')

/**
 * Take at most one small, event-centered crop before a scheduled draw.
 * The owner must repaint the actual sky in the same frame. No seek, clock
 * changes or simulation workers are required to illustrate a solved event.
 */
export function eventFrames(canvas: Ref<HTMLCanvasElement | null>, invalidate: () => void) {
  const pending = new Set<Request>()
  let cache = new WeakMap<AppliedMeteor, { peak: number; url: string }>()
  // A solution can be reused in a different scenario. Its image cannot.
  function clear() {
    cache = new WeakMap()
    pending.clear()
  }
  const request: FrameSampler = (job) => {
    const hit = cache.get(job.source)
    if (hit?.peak === job.peakMs) job.done(hit.url)
    else {
      pending.add(job)
      invalidate()
    }
    return () => pending.delete(job)
  }
  function sample(
    authored: AuthoredSky,
    site: ObserverSite,
    terrain: Terrain,
    draw: (instant: number, view: View, rect: PreviewRect) => void,
  ) {
    const job = pending.values().next().value
    if (!job) return
    pending.delete(job)
    if (pending.size)
      queueMicrotask(() => {
        if (pending.size) invalidate()
      })
    const sky = canvas.value
    if (!sky || !sky.width || authored.find(job.source.definition.id) !== job.source) return
    try {
      const direction = flightDirection(
        job.source.solution,
        flightObserver(site),
        job.peakMs,
        obstructionFor(terrain),
      )
      if (!direction) return
      const preview = document.createElement('canvas')
      preview.width = 192
      preview.height = 112
      const ctx = preview.getContext('2d')
      if (!ctx) return
      const width = sky.clientWidth,
        height = sky.clientHeight
      draw(
        job.peakMs,
        { azimuth: direction.azimuthDeg, altitude: direction.altitudeDeg, fov: 66 },
        { left: 0, top: 0, width, height },
      )
      const scale = Math.min(sky.width / preview.width, sky.height / preview.height, 2)
      const w = preview.width * scale,
        h = preview.height * scale
      ctx.drawImage(
        sky,
        (sky.width - w) / 2,
        (sky.height - h) / 2,
        w,
        h,
        0,
        0,
        preview.width,
        preview.height,
      )
      const url = preview.toDataURL('image/jpeg', 0.89)
      cache.set(job.source, { peak: job.peakMs, url })
      job.done(url)
    } catch {
      // Optional readback may be blocked. Keep the labelled event selectable
      // and let the normal draw handle any actual graphics interruption.
    }
  }
  return {
    request,
    sample,
    clear,
    get needed() {
      return !!pending.size
    },
  }
}
