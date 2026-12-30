import { shallowReactive } from 'vue'
import { afterLastUtcMs, firstUtcMs } from '../astronomy/time'
import type { LocalScenario, Result } from '../persistence'
import { resolveTime } from '../scenarios/time'
import { defaultLeadSeconds } from './openingSession'

type Identity = Pick<LocalScenario, 'id' | 'revision'> & {
  openingUtcMs?: number
  scenario?: LocalScenario['scenario']
}
type Poster = { start: number; peak: number }
type Photo = { url: string; poster: Poster | undefined }
type Renderer = ReturnType<typeof import('./renderSavedPhoto').createPhotoRenderer>
interface Job extends Identity {
  request: AbortController
  saved?: LocalScenario
  poster?: Poster | undefined
}

// A bounded, disposable JPEG cache. Only an explicitly framed meteor adds
// timing to its image. Losing this local hint never invalidates a save.
const prefix = 'emberwane.photo.v1.'
const maxPhotos = 24
const jpeg = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/
const keyOf = ({ id, revision }: Identity) => id + '/' + revision

function leadIn(
  item: Identity,
  peak: number | undefined,
  storedStart?: number,
): Poster | undefined {
  if (peak === undefined || !Number.isFinite(peak)) return
  const start = item.scenario
    ? resolveTime(item.scenario.sky.epochUtcMs, item.scenario.opening.time)
    : (item.openingUtcMs ?? storedStart)
  if (start === undefined || (storedStart !== undefined && storedStart !== start)) return
  const offset = peak - start
  if (
    start >= firstUtcMs &&
    peak < afterLastUtcMs &&
    offset >= defaultLeadSeconds * 1000 &&
    offset <= 30000
  )
    return { start, peak }
}

function cached(item: Identity): Photo | undefined {
  try {
    const value = localStorage.getItem(prefix + item.id)
    if (value && value.length <= 65700 && value.startsWith(item.revision + '\n')) {
      const parts = value.split('\n')
      const url = parts.at(-1)!
      if (url.length > 65536 || !jpeg.test(url)) return
      if (parts.length === 2) return { url, poster: undefined }
      if (parts.length !== 4) return
      const poster = leadIn(item, Number(parts[2]), Number(parts[1]))
      if (poster) return { url, poster }
    }
  } catch {
    // Local storage can be disabled even when the library is available.
  }
}

function persist({ id, revision }: Identity, { url, poster }: Photo) {
  if (url.length > 65536) return
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(prefix) && key !== prefix + id) keys.push(key)
    }
    while (keys.length >= maxPhotos) localStorage.removeItem(keys.pop()!)
    const timing = poster ? poster.start + '\n' + poster.peak + '\n' : ''
    localStorage.setItem(prefix + id, revision + '\n' + timing + url)
  } catch {
    // Quota failures leave the in-memory photo available for this visit.
  }
}

/** Request only the records currently in view, sharing work between the
 * gallery and strip. A committed save keeps its place even after dismissal. */
export function savedPhotos(load: (id: string) => Promise<Result<LocalScenario>>) {
  const photos = shallowReactive(new Map<string, Photo>())
  const queue = new Map<string, Job>()
  const visible = new Map<string, number>()
  let running = false
  let disposed = false

  function src(item: Identity) {
    return photos.get(keyOf(item))?.url
  }
  function peak(item: Identity) {
    if (disposed) return
    const key = keyOf(item)
    const poster = (photos.get(key) ?? queue.get(key) ?? cached(item))?.poster
    return poster && leadIn(item, poster.peak, poster.start)?.peak
  }
  function trim() {
    for (const key of photos.keys()) {
      if (photos.size <= maxPhotos) break
      if (!visible.has(key)) photos.delete(key)
    }
  }
  function remember(item: Identity, photo: Photo) {
    photos.set(keyOf(item), photo)
    trim()
    persist(item, photo)
  }
  async function current({ id, revision }: Identity) {
    const result = await load(id)
    if (result.ok && result.value.id === id && result.value.revision === revision)
      return result.value
  }
  async function run() {
    if (running) return
    running = true
    let renderer: Renderer | undefined
    try {
      for (const [key, job] of queue) {
        const { signal } = job.request
        let timeout: ReturnType<typeof setTimeout> | undefined
        try {
          // Yield between captures. No renderer or simulation worker starts
          // during ordinary discovery, a cache hit, or a fleeting scroll.
          await new Promise<void>((done) => setTimeout(done, 40))
          if (signal.aborted) continue
          const record = job.saved ?? (await current(job))
          if (!record || signal.aborted) continue
          const { createPhotoRenderer } = await import('./renderSavedPhoto')
          if (signal.aborted) continue
          renderer ??= createPhotoRenderer()
          timeout = setTimeout(() => job.request.abort(), 30000)
          // The detached renderer alone sees the peak. The stored opening
          // and all the clock anchors still include the visitor's lead-in.
          const { scenario } = record
          const { poster } = job
          const url = await renderer.render(
            poster
              ? {
                  ...scenario,
                  opening: { ...scenario.opening, time: { kind: 'absolute', utcMs: poster.peak } },
                }
              : scenario,
            signal,
          )
          // A different tab can update or delete this record during rendering.
          if (!signal.aborted && jpeg.test(url) && (await current(job)) && !signal.aborted)
            remember(job, { url, poster })
        } catch {
          // Optional rendering, decode and readback errors must not affect
          // the library or poison the next visible observation's renderer.
          renderer?.dispose()
          renderer = undefined
        } finally {
          clearTimeout(timeout)
          if (queue.get(key) === job) queue.delete(key)
        }
      }
    } finally {
      running = false
      renderer?.dispose()
    }
  }

  function cancel(key: string) {
    queue.get(key)?.request.abort()
    queue.delete(key)
  }
  function remove(id: string) {
    for (const [key, job] of queue) if (job.id === id) cancel(key)
    for (const key of photos.keys()) if (key.startsWith(id + '/')) photos.delete(key)
    try {
      localStorage.removeItem(prefix + id)
    } catch {
      // A blocked cache is independent of the saved observation.
    }
  }
  function save(record: LocalScenario, reuse?: Identity, peakUtcMs?: number) {
    if (disposed) return
    const photo = reuse && (photos.get(keyOf(reuse)) ?? cached(reuse))
    const previous = photo?.poster ?? (reuse && queue.get(keyOf(reuse))?.poster)
    const poster = leadIn(record, peakUtcMs ?? previous?.peak)
    remove(record.id)
    if (photo && photo.poster?.peak === poster?.peak) return remember(record, photo)
    queue.set(keyOf(record), {
      id: record.id,
      revision: record.revision,
      saved: record,
      poster,
      request: new AbortController(),
    })
    void run()
  }
  function preview(item: Identity) {
    if (disposed) return () => {}
    const key = keyOf(item)
    visible.set(key, (visible.get(key) ?? 0) + 1)
    if (!photos.has(key) && !queue.has(key)) {
      const photo = cached(item)
      if (photo) {
        photos.set(key, photo)
        trim()
      } else {
        queue.set(key, { id: item.id, revision: item.revision, request: new AbortController() })
        void run()
      }
    }
    let released = false
    return () => {
      if (disposed || released) return
      released = true
      const remaining = visible.get(key)! - 1
      if (remaining) return void visible.set(key, remaining)
      visible.delete(key)
      if (!queue.get(key)?.saved) cancel(key)
      trim()
    }
  }
  function dispose() {
    disposed = true
    for (const job of queue.values()) job.request.abort()
    queue.clear()
    visible.clear()
    photos.clear()
  }
  return { src, peak, preview, save, remove, dispose }
}
