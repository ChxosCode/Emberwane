import { cometAssessment, type CometVisibility } from '../astronomy/comets/visibility'
import type { CometId } from '../astronomy/comets/catalog'
import type { Terrain } from '../landscapes/obstruction'
import type { Environment } from '../simulation/visibility/environment'
import { sameSettings } from './sameSettings'

// The cloud column costs 320 samples per ray. Spread just one future
// assessment over existing sky draws, without creating frames or timers.
// A miss, an edit or a seek always uses the ordinary synchronous path.
export function cometPreview() {
  let pending:
    | {
        env: Environment
        id: CometId
        terrain: Terrain | null
        work: ReturnType<typeof cometAssessment>
        result?: CometVisibility | null
      }
    | undefined
  function advance(id: CometId, env: Environment, terrain: Terrain | null) {
    if (!env.clouds || env.clouds.utcMs !== env.sky.utcMs) return
    if (pending?.env !== env || pending.id !== id || pending.terrain !== terrain) {
      const skyUtcMs = env.sky.utcMs + 1000
      pending = {
        env,
        id,
        terrain,
        work: cometAssessment({
          id,
          site: env.sky.site,
          skyUtcMs,
          appearanceUtcMs: skyUtcMs,
          conditions: env.conditions,
          weather: env.clouds.weather,
          terrain,
        }),
      }
      return
    }
    if (pending.result !== undefined) return
    const answer = pending.work.next()
    if (answer.done) pending.result = answer.value
  }
  function ready(env: Environment, terrain: Terrain | null) {
    if (
      !pending?.result ||
      !env.clouds ||
      pending.terrain !== terrain ||
      pending.result.skyUtcMs !== env.sky.utcMs ||
      env.clouds.utcMs !== env.sky.utcMs ||
      pending.env.clouds?.weather !== env.clouds.weather ||
      !sameSettings(pending.env.sky.site, env.sky.site) ||
      !sameSettings(pending.env.conditions, env.conditions)
    )
      return undefined
    return { id: pending.id, reading: pending.result }
  }
  return {
    advance,
    ready,
    clear() {
      pending = undefined
    },
  }
}
