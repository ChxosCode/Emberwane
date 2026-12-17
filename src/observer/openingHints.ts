import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { examples, type FeaturedMeteor } from './examples'
import type { View } from './view'

export type OpeningHint = 'introduction' | 'actions' | 'camera'

/** Each Watch launch owns its own progress. Parking an observation preserves
 * that progress without keeping discarded examples alive. */
export function createOpeningHints() {
  const visits = new WeakMap<FeaturedMeteor, ReturnType<typeof initial>>()
  function initial() {
    return { dismissed: false, moved: false, replay: false, latest: -Infinity }
  }
  function visit(event: FeaturedMeteor) {
    let state = visits.get(event)
    if (!state) {
      state = initial()
      visits.set(event, state)
    }
    return state
  }
  function sample(event: FeaturedMeteor, utcMs: number, view: View): OpeningHint | null {
    const state = visit(event)
    const guide = examples[event.id]
    if (state.dismissed) return null
    if (
      view.azimuth !== guide.view.azimuth ||
      view.altitude !== guide.view.altitude ||
      view.fov !== guide.view.fov
    )
      state.moved = true

    // Scrubbing backward must not restart the tutorial. Only an explicit
    // replay can re-arm the actions once their window has passed.
    if (utcMs < state.latest) {
      state.replay = true
      return null
    }
    state.latest = utcMs
    if (!state.moved && !state.replay && utcMs < guide.observation.epochUtcMs + 5000)
      return 'introduction'
    const afterWake = utcMs - (event.endMs + LIGHT_HISTORY_MS + 250)
    if (afterWake < 0) return null
    if (afterWake < 8000) return 'actions'
    return event.opening && !state.moved && !state.replay && afterWake < 12000 ? 'camera' : null
  }
  return {
    sample,
    dismiss(event: FeaturedMeteor) {
      visit(event).dismissed = true
    },
    replay(event: FeaturedMeteor) {
      const state = visit(event)
      state.replay = true
      state.latest = -Infinity
    },
  }
}
