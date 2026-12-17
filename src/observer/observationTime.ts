import type { Observation } from '../astronomy/observation'
import type { Playback } from './playback'

/** A position in the real sky always names its instant. Only the demo uses elapsed time. */
export interface SkyPosition {
  readonly observation: Observation
  readonly utcMs: number
  readonly earliestUtcMs: number
}
export type ObservationPosition = SkyPosition | { observation: null; elapsedSeconds: number }

export function skyStart(observation: Observation): SkyPosition {
  return { observation, utcMs: observation.epochUtcMs, earliestUtcMs: observation.epochUtcMs }
}

/** Playback counts nonnegative seconds. A study can start before the configured
 * epoch without changing that epoch or moving the observation's minute grid. */
export class ObservationTime {
  readonly observation: Observation
  private readonly clock: Playback
  private originUtcMs: number

  constructor(clock: Playback, position: SkyPosition, now: number) {
    this.clock = clock
    this.observation = position.observation
    this.originUtcMs = position.earliestUtcMs
    clock.seek((position.utcMs - this.originUtcMs) / 1000, now)
  }

  utc(seconds: number) {
    return this.originUtcMs + seconds * 1000
  }

  earliest(utcMs: number) {
    return utcMs < this.observation.epochUtcMs ? this.originUtcMs : this.observation.epochUtcMs
  }

  bookmark(): SkyPosition {
    const utcMs = this.utc(this.clock.presentedSeconds)
    return { observation: this.observation, utcMs, earliestUtcMs: this.earliest(utcMs) }
  }

  // An explicit seek may extend the range. Moving forward within the
  // temporary interval keeps its lower bound until we cross the start.
  seek(utcMs: number, now: number, lower = this.earliest(this.utc(this.clock.presentedSeconds))) {
    const start = this.observation.epochUtcMs
    this.originUtcMs = utcMs < start ? Math.min(lower, utcMs) : start
    const seconds = (utcMs - this.originUtcMs) / 1000
    this.clock.seek(seconds, now)
    return seconds
  }

  skip(deltaSeconds: number, now: number) {
    const utcMs = this.utc(this.clock.seconds(now))
    const target = Math.max(this.earliest(utcMs), utcMs + deltaSeconds * 1000)
    this.clock.seek((target - this.originUtcMs) / 1000, now)
  }
}
