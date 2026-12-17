import { perseidCalibration } from '../flights/perseidCalibration'
import { perseidFlux, perseidReference } from './perseidActivity'
import { perseids } from './perseids'
import { prepareShower } from './prepare'

// Compose from the original arrival stream and fitted data. The archived
// empirical-only definition remains a separate consumer of the public API.
const domain = {
  confidence: 'experimental',
  massMg: perseidCalibration.massMg,
  geocentricKmS: perseidCalibration.geocentricKmS,
} as const

export const perseidNumericalDefinition = prepareShower({
  ...perseids,
  singular: 'Perseid',
  classification: 'annual',
  parentBody: perseidReference.parentBody,
  nominalZhr: perseidReference.nominalZhr,
  calibrationVersion: 2,
  primaryPopulationId: 'stream',
  defaults: {
    model: 'empirical',
    minimumMg: perseids.populations[0].mass.minMg,
    emission: 'neutral',
    profile: 'reference',
    structure: 'intact',
    composition: 'ci',
  },
  massThresholds: [0.022, 0.05, 0.1, 0.2, 1, 10, 100, 1000],
  models: {
    empirical: perseidCalibration,
    classical: { ...domain, description: 'Experimental · Drag and effective ablation.' },
    thermal: { ...domain, description: 'Experimental · Heating, evaporation and drag.' },
  },
  guide: {
    constellation: 'Per',
    stars: [15863, 13268], // Mirfak and Miram
    streamLabel: 'GMN',
    calendarLabel: 'IMO',
    peakLabel: 'August peak',
    seasonLabel: 'July 17 – August 24',
    peakDatesLabel: 'August 12–13',
    speedKmS: 59,
    radiantRegion: 'Near Perseus',
    chicagoUtcMs: Date.UTC(2026, 7, 13, 8),
    // IMO 2026 Table 6 at 00:00 UTC, expressed in J2000 solar longitude.
    // July 17 interpolates July 15–20. August 25 is the exclusive endpoint.
    calendar: [
      [perseidFlux.nodes[0][0], 8, 50.8],
      [116.9580904762609, 11, 52],
      [121.73177645902888, 22, 53],
      [126.50829402716306, 29, 54],
      [132.24776625068387, 37, 56],
      [137.03977626960216, 45, 57],
      [141.8405078046991, 51, 58],
      [146.64903575906908, 57, 58],
      [perseidFlux.nodes.at(-1)![0], 63, 58],
    ],
  },
  source: {
    label: 'GMN · Perseid flights 2022–24',
    url: 'https://globalmeteornetwork.org/data/',
    license: { label: 'CC BY 4.0', url: perseidReference.license },
    limitations:
      'Empirical extrapolates faint and exceptional events. Numerical models use the controlled reference material. Early light above 120 km is omitted.',
    references: [
      'docs/perseids/README.md',
      'docs/perseids/kinematics.md',
      'docs/perseids/flights.md',
      'docs/perseids/flight-validation.md',
      'docs/perseids/numerics.md',
      'docs/perseids/materials.md',
      'docs/perseids/numerical-sky.md',
      'docs/sky-navigation.md',
    ],
  },
})
