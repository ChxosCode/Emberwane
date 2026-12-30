import type { DiscoveryReply } from './discovery.worker'
import type { DiscoveryRequest, DiscoveryResult } from './types'

const aborted = () => new DOMException('Discovery cancelled.', 'AbortError')

/** One disposable worker per cache miss. The synchronous search cannot
 * receive a cancellation message until after it has finished. */
export function createDiscovery() {
  let cancel: (() => void) | undefined
  let disposed = false
  const cache = new Map<string, DiscoveryResult>()
  const masks = new WeakMap<NonNullable<DiscoveryRequest['terrain']>, number>()
  let serial = 0

  function search(request: DiscoveryRequest, signal?: AbortSignal): Promise<DiscoveryResult> {
    return new Promise((resolve, reject) => {
      cancel?.()
      if (disposed || signal?.aborted) return reject(aborted())

      // Terrain is immutable by identity. Snapshot only the small settings
      // as JSON to strip reactive proxies and avoid serializing pixel masks.
      const { terrain, ...settings } = request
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
  }
  return { search, dispose }
}
