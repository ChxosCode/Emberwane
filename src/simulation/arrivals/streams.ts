import type { Shower, resolvePopulations } from './profile'

type BaseStream = ReturnType<typeof resolvePopulations>[number]

export interface ArrivalStream extends BaseStream {
  readonly suffix: string
  readonly keep: number
}

export const activityLevels = [
  25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400,
] as const
export const fireballLevels = [0, 1, 2, 3] as const
export const brightnessLevels = [1, 2, 5, 12, 40] as const

// Creative additions are deliberately independent of the calibrated stream.
// The extra large-body stream contributes 0.1, 0.5 or 2% of ordinary
// arrivals. This is a frequency of candidates, never a promise of a fireball
// in view. The normal light model and local optics decide that.
const largeBodyShare = [0, 0.001, 0.005, 0.02] as const

/** Each independent stream is drawn at a fixed maximum rate and thinned
 * with its own per-entry key. Increasing either control is therefore monotone
 * and never changes the time, path or mass of a retained crossing. */
export function arrivalStreams(shower: Shower, base: BaseStream[]): ArrivalStream[] {
  const { activity = 100, fireballs = 0 } = shower.meteorControls ?? {}
  if (!activityLevels.some((v) => v === activity) || !fireballLevels.includes(fireballs))
    throw new RangeError('Invalid meteor frequency')
  const rate = activity / 100
  return base.flatMap((stream) => {
    const draws: ArrivalStream[] = []
    for (let i = 0; i < rate; i++) {
      draws.push({ ...stream, suffix: i ? '.activity' + i : '', keep: Math.min(1, rate - i) })
    }
    const minMg = Math.max(stream.mass.minMg, 10000)
    if (fireballs && minMg < stream.mass.maxMg) {
      const ceiling = largeBodyShare[3] * 4
      draws.push({
        ...stream,
        mass: { ...stream.mass, minMg },
        suffix: '.heavy1',
        keep: (rate * largeBodyShare[fireballs]) / ceiling,
        flux: (longitude) => stream.flux(longitude) * ceiling,
      })
    }
    return draws
  })
}
