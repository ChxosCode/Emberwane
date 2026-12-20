import { watch } from 'vue'
import { geminidShower, prepareShower } from '../simulation/showers'
import { createSkyBuffer, type PreparedCoverage } from './skyBuffer'
import type { Configuration } from './skyProtocol'
import { createSkyService } from './skyService'

export type { PreparedCoverage } from './skyBuffer'

/** Use a private worker for the opening second. The current observation's
 * service, reports and playback history remain live until activation succeeds. */
export async function prepareScenarioCoverage(
  config: Configuration,
  openingUtcMs: number,
  minimumMg: number,
  signal: AbortSignal,
): Promise<PreparedCoverage> {
  signal.throwIfAborted()
  // Pin the identity for both the request and the handoff. An edit during
  // preparation must never re-label the returned motions as the newer sky.
  const source = {
    ...config,
    site: { ...config.site },
    shower: prepareShower(config.shower ?? geminidShower),
  }
  const service = createSkyService()
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const buffer = createSkyBuffer(service, finish)
  const stop = watch(
    buffer.timing,
    (phase) => {
      if (phase === 'stalled') finish()
    },
    { flush: 'sync' },
  )
  signal.addEventListener('abort', finish, { once: true })
  try {
    service.configure(source)
    // Read as paused to avoid issuing lookahead while the old sky is held.
    buffer.read(openingUtcMs, minimumMg, false)
    await done
    signal.throwIfAborted()
    const prepared = buffer.prepared(source, openingUtcMs, minimumMg)
    if (!prepared) {
      throw Object.assign(new Error('Unable to prepare the opening trajectories.'), {
        issue: buffer.issue() ?? 'interrupted',
      })
    }
    return prepared
  } finally {
    signal.removeEventListener('abort', finish)
    stop()
    buffer.reset()
    service.close()
  }
}
