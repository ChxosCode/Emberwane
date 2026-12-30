import { brightnessLevels } from './streams'
import { prepareShower } from '../showers/prepare'
import type { ShowerDefinition } from '../showers/types'

/** Generation, display and the seed to restore are independent. Unsaved
 * changes to one must never shift the random sequence used by the others. */
export interface MeteorControls {
  readonly activity: number
  readonly fireballs: 0 | 1 | 2 | 3
  readonly brightness: 1 | 2 | 5 | 12 | 40
  readonly originalSeed?: number
}

export const naturalMeteors: MeteorControls = Object.freeze({
  activity: 100,
  fireballs: 0,
  brightness: 1,
})
const legacyEnhanced = Object.freeze({ ...naturalMeteors, brightness: 40 as const })

export function meteorControls(shower: ShowerDefinition, enhanced = false): MeteorControls {
  return shower.meteorControls ?? (enhanced ? legacyEnhanced : naturalMeteors)
}

/** Controls travel on the immutable definition already used by the worker,
 * exact lookups, timeline and activation. Never modify the catalog resource. */
export function withMeteorControls(
  shower: ShowerDefinition,
  controls: MeteorControls = naturalMeteors,
): ShowerDefinition {
  const { activity, fireballs, brightness, originalSeed } = controls
  if (
    !brightnessLevels.includes(brightness) ||
    (originalSeed !== undefined &&
      (!Number.isInteger(originalSeed) || originalSeed < 0 || originalSeed > 0xffffffff))
  )
    throw new RangeError('Invalid meteor adjustments')
  const { meteorControls: previous, ...base } = shower
  if (activity === 100 && !fireballs && brightness === 1 && originalSeed === undefined)
    return previous ? prepareShower(base) : shower
  return prepareShower({
    ...base,
    meteorControls: {
      activity,
      fireballs,
      brightness,
      ...(originalSeed !== undefined && { originalSeed }),
    },
  })
}

/** A full-period 32-bit sequence. Every press changes only the sky's meteor seed. */
export function nextMeteorSeed(seed: number) {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0
}
