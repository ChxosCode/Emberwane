import { fluxAt, geminidFlux, validateFlux, type FluxProfile } from './flux'
import { geminidKinematics, validateKinematics, type Kinematics } from './kinematics'
import { validateMass, type MassDistribution } from './sampling'

export interface Population {
  readonly id: string
  readonly motion: Kinematics
  readonly mass: MassDistribution
  /** An independent physical flux or a relative share of the common flux. */
  readonly activity: { readonly profile: FluxProfile } | { readonly weight: number }
}

export interface Shower {
  readonly meteorControls?: import('./controls').MeteorControls
  readonly id: string
  readonly version: number
  readonly name: string
  readonly commonFlux?: FluxProfile
  readonly populations: readonly Population[]
}

/** Version 1 uses the equivalent mass limit of the GMN 2020–21 peak.
 * The 1 kg cap is a modeling choice, not a calibrated fireball frequency. */
export const geminids: Shower = {
  id: 'GEM',
  version: 1,
  name: 'Geminids · GMN 2020–21',
  populations: [
    {
      id: 'stream',
      motion: geminidKinematics,
      mass: { minMg: 0.2, maxMg: 1_000_000, index: 1.7 },
      activity: { profile: geminidFlux },
    },
  ],
}

function validateId(id: string) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id))
    throw new RangeError('Invalid shower or population ID')
}

/** Resolve shared weights once. Independent populations never dilute the others. */
export function resolvePopulations(shower: Shower) {
  validateId(shower.id)
  if (!Number.isSafeInteger(shower.version) || shower.version < 1 || !shower.populations.length) {
    throw new RangeError('Expected a versioned shower with at least one population')
  }
  const shared = shower.commonFlux
  if (shared) validateFlux(shared)
  const ids = new Set<string>()
  let total = 0
  // Sum floating-point weights in a stable order even after reordering a preset.
  const populations = [...shower.populations].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  )
  for (const { id, mass, motion, activity } of populations) {
    validateId(id)
    if (ids.has(id)) throw new RangeError('Duplicate population ID')
    ids.add(id)
    validateMass(mass)
    validateKinematics(motion)
    if (Object.hasOwn(activity, 'weight') === Object.hasOwn(activity, 'profile'))
      throw new RangeError('Choose one activity model')
    if ('weight' in activity) {
      if (!shared || !(activity.weight > 0) || !Number.isFinite(activity.weight)) {
        throw new RangeError('Weighted populations require positive weights and a common flux')
      }
      total += activity.weight
    } else validateFlux(activity.profile)
  }
  if (!Number.isFinite(total)) throw new RangeError('Invalid total weight')
  return populations.map(({ id, mass, motion, activity }) => {
    const profile = 'profile' in activity ? activity.profile : shared!
    const share = 'weight' in activity ? activity.weight / total : 1
    return {
      id,
      mass,
      motion,
      profile,
      flux: (longitudeDeg: number) => share * fluxAt(profile, longitudeDeg),
    }
  })
}
