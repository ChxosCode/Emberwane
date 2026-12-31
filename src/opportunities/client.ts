import type { DiscoveryReply } from './discovery.worker'
import { civil } from '../exploration/civil'
import { observingNight } from './calendar'
import type { DiscoveryRequest, DiscoveryResult, Opportunity } from './types'

const aborted = () => new DOMException('Discovery cancelled.', 'AbortError')

function periodKey({ site, place, utcMs, horizon }: DiscoveryRequest) {
  const period =
    horizon === 'world'
      ? civil(utcMs, place.zone).date.slice(0, 4)
      : horizon === 'highlights'
        ? 'all'
        : observingNight(utcMs, place.zone).date
  return [site.latitudeDeg, site.longitudeDeg, site.elevationM, place.zone, horizon, period].join(
    '/',
  )
}

/** One disposable worker per cache miss. The synchronous search cannot
 * receive a cancellation message until after it has finished. */
export function createDiscovery() {
  let cancel: (() => void) | undefined
  let disposed = false
  const cache = new Map<string, DiscoveryResult>()
  // Freeze only the short subject list for each period. A revisit stays
  // consistent even after the larger worker result has been evicted.
  const snapshots = new Map<string, readonly string[]>()
  let visits: Pick<Opportunity, 'id' | 'key'>[] = []
  function recordVisit({ id, key }: Pick<Opportunity, 'id' | 'key'>) {
    if (!disposed) visits = [...visits.filter((v) => v.id !== id).slice(-7), { id, key }]
  }
  const masks = new WeakMap<NonNullable<DiscoveryRequest['terrain']>, number>()
  let serial = 0

  function search(request: DiscoveryRequest, signal?: AbortSignal): Promise<DiscoveryResult> {
    return new Promise((resolve, reject) => {
      cancel?.()
      if (disposed || signal?.aborted) return reject(aborted())

      // Terrain is immutable by identity. Snapshot only the small settings
      // as JSON to strip reactive proxies and avoid serializing pixel masks.
      const { terrain, ...settings } = request
      const period = periodKey(settings)
      const subjects =
        snapshots.get(period) ?? settings.recentSubjects?.slice(-8) ?? visits.map((v) => v.key)
      if (subjects.length || settings.recentSubjects) settings.recentSubjects = subjects
      const json = JSON.stringify(settings, (_, value) => {
        if (typeof value === 'number' && !Number.isFinite(value))
          throw new RangeError('Invalid discovery settings.')
        return value
      })
      if (terrain && !masks.has(terrain)) masks.set(terrain, ++serial)
      const key = `${terrain ? masks.get(terrain) : terrain}:${json}`
      const cached = cache.get(key)
      if (cached) return resolve(structuredClone(cached))

      const worker = new Worker(new URL('./discovery.worker.ts', import.meta.url), {
        type: 'module',
      })
      function finish() {
        if (cancel !== abort) return false
        cancel = undefined
        signal?.removeEventListener('abort', abort)
        worker.terminate()
        return true
      }
      function fail(cause: unknown) {
        if (finish()) reject(cause)
      }
      function abort() {
        fail(aborted())
      }
      cancel = abort
      signal?.addEventListener('abort', abort)
      worker.onerror = (event) => {
        event.preventDefault()
        fail(new Error(event.message || 'Discovery worker failed.'))
      }
      worker.onmessageerror = () => fail(new Error('Could not read discovery results.'))
      worker.onmessage = ({ data }: MessageEvent<DiscoveryReply>) => {
        if (!finish()) return
        if (!data || typeof data !== 'object') return reject(new Error('Invalid discovery reply.'))
        if ('error' in data) return reject(new Error(data.error))
        const result = data.result
        if (
          result?.horizon !== settings.horizon ||
          !Array.isArray(result.items) ||
          !Number.isFinite(result.startUtcMs) ||
          !Number.isFinite(result.endUtcMs)
        )
          return reject(new Error('Incomplete discovery results.'))
        if (cache.size >= 4) cache.delete(cache.keys().next().value!)
        snapshots.set(period, subjects)
        cache.set(key, structuredClone(result))
        resolve(result)
      }
      try {
        // No transfer list. The caller still owns the live terrain arrays.
        worker.postMessage({ ...JSON.parse(json), terrain })
      } catch (error) {
        fail(error)
      }
    })
  }

  function dispose() {
    disposed = true
    cancel?.()
    cache.clear()
    snapshots.clear()
    visits = []
  }
  return { search, recordVisit, dispose }
}
