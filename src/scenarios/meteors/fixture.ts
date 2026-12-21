import manifest from '../../../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { createArrivals, entryRegion } from '../../simulation/arrivals'
import { compositionProfiles } from '../../simulation/composition/profiles'
import { breakupDefaults } from '../../simulation/fragmentation/settings'
import { geminidShower, perseidShower, showerKey } from '../../simulation/showers'
import type { MeteorResult, MeteorValues } from './types'

export function valid<T>(result: MeteorResult<T>) {
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result.value
}

// A spatial query gives an independent check on the single-cell resolver.
export function referenceMeteor(name: 'GEM' | 'PER' = 'GEM') {
  const shower = name === 'GEM' ? geminidShower : perseidShower
  const { site, seed, events } = manifest.guidedObservations
  const event = events.find((value) => value.shower === showerKey(shower))!
  const epoch = Date.parse(event.watchStartUtc)
  const utcMs = Date.parse(event.crossingUtc)
  const arrivals = createArrivals(seed, shower)
  const region = entryRegion(site, 150)
  const generated = arrivals.between(epoch, epoch + 60000, region)
  const entry = generated.find((e) => e.id === event.id)!
  const values: MeteorValues = {
    id: 'authored:primary',
    role: 'replacement',
    source: {
      id: event.id,
      utcMs,
      showerId: shower.id,
      showerVersion: shower.version,
      populationId: 'stream',
      seed,
    },
    time: { kind: 'absolute', utcMs },
    experiment: {
      massMg: 316,
      speedKmS: event.airRelativeKmS,
      densityKgM3: 2000,
      heatMJkg: 6,
      efficiencyPercent: 0.7,
    },
    profile: 'mixture',
    breakup: { ...breakupDefaults('split'), trigger: 'time', threshold: 0.2 },
    spectrum: {
      kind: 'material',
      settings: { lines: 0.61, evolution: true },
      composition: compositionProfiles.enriched,
    },
    appearance: { optics: 'refined', corePx: 1.1, envelope: 0.31, glare: 0 },
  }
  return { epoch, entry, values, generated, site, shower, arrivals, region }
}
