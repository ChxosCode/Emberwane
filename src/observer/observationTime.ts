import type { Observation } from '../astronomy/observation'
import { firstUtcMs, afterLastUtcMs } from '../astronomy/time'
import type { Playback } from './playback'

export const firstInstant = firstUtcMs
export const lastInstant = afterLastUtcMs - 1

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
  // Preserve the legacy pre-roll metadata for private workspace readers.
  // It no longer limits navigation or the physical search interval.
  private preRoll: number

  constructor(clock: Playback, position: SkyPosition, now: number) {
    this.clock = clock
    this.observation = position.observation
    // Count playback seconds from a nearby instant, not from 1900. This
    // preserves sub-millisecond crossing precision during long-distance travel.
    this.originUtcMs = position.utcMs
    this.preRoll = position.earliestUtcMs
    clock.seek(0, now)
  }

  utc(seconds: number) {
    return this.originUtcMs + seconds * 1000
  }

  earliest(utcMs: number) {
    return utcMs < this.observation.epochUtcMs
      ? Math.min(utcMs, this.preRoll)
      : this.observation.epochUtcMs
  }

  bookmark(): SkyPosition {
    const utcMs = this.utc(this.clock.presentedSeconds)
    return { observation: this.observation, utcMs, earliestUtcMs: this.earliest(utcMs) }
  }

  seek(utcMs: number, now: number) {
    this.preRoll = Math.min(utcMs, this.earliest(this.utc(this.clock.presentedSeconds)))
    this.originUtcMs = utcMs
    this.clock.seek(0, now)
    return 0
  }

  skip(deltaSeconds: number, nowMs: number) {
    const utcMs = this.utc(this.clock.seconds(nowMs))
    const target = Math.max(firstInstant, Math.min(lastInstant, utcMs + deltaSeconds * 1000))
    this.seek(target, nowMs)
  }
}
