import type { EntryIdentity } from '../arrivals/identity'
import { randomStream } from '../arrivals/sampling'

/** Preserve the source draw for a replacement. An addition has its own draw. */
export function observerDraw(entry: EntryIdentity, observerSeed: number) {
  return randomStream(entry.draws?.observer ?? entry.id, 'perception-v1', observerSeed)()
}

// IMO Handbook for Meteor Observers, Table 7.4. Field-averaged probabilities
// at lm − m from −0.4 through +7.6 mag, in 0.2 mag increments.
// https://www.imo.net/files/books/Handbook_for_meteors_observers.pdf#page=151
const probabilities = [
  0.00046, 0.0011, 0.0023, 0.0046, 0.0081, 0.0122, 0.0182, 0.0257, 0.03444, 0.04365, 0.05495,
  0.06918, 0.08511, 0.10351, 0.13, 0.16, 0.2, 0.24, 0.29, 0.34674, 0.4, 0.46, 0.52, 0.57544,
  0.63096, 0.67764, 0.71, 0.74, 0.77, 0.79, 0.81, 0.83, 0.85, 0.87, 0.89, 0.91, 0.93, 0.94, 0.96,
  0.98, 1,
]

/** One probability per meteor, independent of the number of sampled instants.
 * Taper to zero one bin beyond the faintest empirical datum. */
export function perceptionProbability(deltaMag: number) {
  if (Number.isNaN(deltaMag)) throw new RangeError('Invalid magnitude difference')
  const bin = deltaMag * 5 + 2
  if (bin <= -1) return 0
  if (bin >= probabilities.length - 1) return 1
  const i = Math.floor(bin)
  const lo = probabilities[i] ?? 0
  return lo + (probabilities[i + 1]! - lo) * (bin - i)
}
