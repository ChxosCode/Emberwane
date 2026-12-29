import { cometCatalog } from '../../../src/astronomy/comets/catalog'
import { dustInterval } from './dustGrid'
import {
  dustFrameBytes,
  type DustRequest,
  type DustFrame,
  type DustJob,
  type DustReply,
} from './dustProtocol'

const spawn = () => new Worker(new URL('./dustWorker.ts', import.meta.url), { type: 'module' })
const initialStats = () => ({
  pending: false,
  error: '',
  ms: 0,
  bytes: 0,
  count: 0,
  intervalHours: 0,
})

interface WindowRequest {
  request: DustRequest
  times: number[]
  key: string
}

function sameFrame(frame: DustFrame, { id, site, utcMs }: DustRequest) {
  return (
    frame.id === id &&
    frame.utcMs === utcMs &&
    frame.site.latitudeDeg === site.latitudeDeg &&
    frame.site.longitudeDeg === site.longitudeDeg &&
    frame.site.elevationM === site.elevationM &&
    frame.data instanceof Uint8Array &&
    frame.data.length === dustFrameBytes
  )
}

/** One worker job in flight, no FIFO. Scrubbing replaces the requested window,
 * while ordinary playback updates only the interpolation weight. */
export function createDustCache(
  invalidate: (visible: boolean, built: boolean) => void,
  makeWorker = spawn,
) {
  const stats = initialStats()
  const maps = new Map<number, DustFrame>()
  let worker: Worker | null = null
  let job: DustJob | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let serial = 0
  let wanted: WindowRequest | null = null
  let prefetch = true
  let disposed = false

  function stop() {
    clearTimeout(timer)
    worker?.terminate()
    worker = null
    job = null
  }

  function clear() {
    stop()
    wanted = null
    prefetch = true
    maps.clear()
    Object.assign(stats, initialStats())
  }

  function fail(error: string) {
    const failed = job?.request.utcMs
    stop()
    if (wanted && failed !== wanted.times[0] && failed !== wanted.times[1]) {
      // A speculative failure must neither hide a valid pair nor spin in a
      // retry loop. A future visible request can try that knot again.
      prefetch = false
      pump()
    } else {
      stats.error = error || 'Dust reconstruction failed.'
      stats.pending = false
    }
  }

  function accept(reply: DustReply) {
    if (!wanted || !job || reply.serial !== job.serial) return
    if ('error' in reply) return fail(reply.error)
    const { frame, ms } = reply
    if (!sameFrame(frame, job.request)) return fail('Unexpected dust map. Please retry.')
    clearTimeout(timer)
    job = null
    if (wanted.times.includes(frame.utcMs)) {
      if (maps.size >= 4) {
        // Evict the oldest map outside the four currently useful knots.
        for (const key of maps.keys()) {
          if (!wanted.times.includes(key)) {
            maps.delete(key)
            break
          }
        }
      }
      maps.set(frame.utcMs, frame)
      stats.ms = ms
      stats.count = maps.size
      stats.bytes = maps.size * frame.data.byteLength
    }
    pump()
  }

  function connect() {
    const owner = makeWorker()
    owner.onmessage = ({ data }: MessageEvent<DustReply>) => {
      if (worker !== owner) return
      const pending = stats.pending
      accept(data)
      invalidate(pending && !stats.pending, 'frame' in data)
    }
    owner.onerror = owner.onmessageerror = () => {
      if (worker !== owner) return
      fail('Dust worker unavailable. Please retry.')
      invalidate(!stats.pending && !!stats.error, false)
    }
    return owner
  }

  function pump() {
    if (!wanted || stats.error) return
    const index = wanted.times.findIndex((time) => !maps.has(time))
    stats.pending = index === 0 || index === 1
    if (job || index < 0 || (!stats.pending && !prefetch)) return
    const request = { ...wanted.request, utcMs: wanted.times[index]! }
    job = { serial: ++serial, request }
    try {
      worker ??= connect()
      worker.postMessage(job)
      timer = setTimeout(() => {
        fail('Dust reconstruction timed out. Please retry.')
        invalidate(!stats.pending && !!stats.error, false)
      }, 30_000)
    } catch {
      fail('Dust worker unavailable. Please retry.')
    }
  }

  function read({ id, site, utcMs }: DustRequest) {
    if (disposed) return null
    const interval = dustInterval(id, utcMs)
    if (!interval) {
      clear()
      return null
    }
    const { before, after, next, previous, mix, intervalHours } = interval
    const { latitudeDeg, longitudeDeg, elevationM } = site
    const revision = cometCatalog.find((a) => a.id === id)!.revision
    const key = [id, revision, latitudeDeg, longitudeDeg, elevationM].join('/')
    if (wanted && wanted.key !== key) clear()
    if (!wanted || wanted.times[0] !== before) {
      const times = [before, after, next, previous].filter((n) => n !== null)
      // Only send plain coordinates. Named sites in the viewer can be Vue proxies.
      wanted = {
        key,
        times,
        request: { id, utcMs, site: { latitudeDeg, longitudeDeg, elevationM } },
      }
      stats.error = ''
      stats.intervalHours = intervalHours
      prefetch = true
      pump()
    }
    const a = maps.get(before),
      b = maps.get(after)
    return a && b ? { before: a, after: b, mix } : null
  }

  function retry() {
    if (disposed || !stats.error) return
    stats.error = ''
    prefetch = true
    pump()
    invalidate(true, false)
  }

  function dispose() {
    disposed = true
    clear()
  }
  return { read, stats, retry, clear, dispose }
}
