import { watch } from 'vue'
import type { View } from '../../../src/observer/view'
import type { TemporalStudy } from '../../../src/renderer/clouds/temporal'
import type { Settings } from './weather'

interface Step {
  utcMs: number
  view: View
  reset: boolean
}
declare global {
  interface Window {
    temporalTrack?: { step: (at: Step) => Promise<void>; end: () => Promise<void> }
  }
}

// Ordinary scrubbing always means a fresh observation. The explicit
// track is the only way to submit contiguous poses at a frozen clock.
export function installTemporalTrack() {
  let generation = 0,
    number = 0,
    requested: Step | undefined
  const invalidate = () => {
    requested = undefined
    generation++
  }
  document.addEventListener('visibilitychange', invalidate)
  window.addEventListener('pagehide', invalidate)
  // A seek followed immediately by Play may not draw the paused UTC.
  // Observe the transport synchronously, even between animation frames.
  const session = window.cloudStudy
  const stopTransport = watch([() => session.playing, () => session.rate], () => generation++, {
    flush: 'sync',
  })
  const track = {
    async step(at: Step) {
      const s = window.cloudStudy
      if (
        !s.ready ||
        document.hidden ||
        at.utcMs < s.scene.startUtcMs ||
        ![at.utcMs, at.view.azimuth, at.view.altitude, at.view.fov].every(Number.isFinite)
      )
        throw Error('Invalid temporal step')
      if (at.reset) invalidate()
      requested = at
      number++
      try {
        s.seek(at.utcMs - s.scene.startUtcMs)
        Object.assign(s.view, at.view)
        await s.settle()
      } finally {
        if (requested === at) requested = undefined
      }
    },
    async end() {
      invalidate()
      const s = window.cloudStudy
      if (s?.ready) {
        s.redraw()
        if (!document.hidden) await s.settle()
      }
    },
  }
  window.temporalTrack = track
  return {
    sample(s: Settings, utc: number, measuring: boolean, aurora: boolean): TemporalStudy {
      const explicit = requested && !session?.playing && Math.abs(requested.utcMs - utc) < 0.001
      if (!explicit) requested = undefined
      const mode =
        measuring || document.hidden || !session?.ready
          ? 'paused'
          : explicit
            ? 'track'
            : !session.playing
              ? 'paused'
              : session.rate === 1
                ? 'live'
                : 'fast'
      return {
        pair: [s.temporalLeft, s.temporalRight],
        aurora,
        view: s.temporalView,
        revision: JSON.stringify([
          generation,
          s.historyReset,
          s.sceneVisit,
          session?.sunlight,
          session?.moonlight,
          session?.landscape,
          session?.replaying,
        ]),
        strength: s.historyStrength,
        mode,
        step: explicit ? number : 0,
      }
    },
    dispose() {
      stopTransport()
      document.removeEventListener('visibilitychange', invalidate)
      window.removeEventListener('pagehide', invalidate)
      if (window.temporalTrack === track) delete window.temporalTrack
    },
  }
}
