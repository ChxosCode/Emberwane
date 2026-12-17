import { perseidCalibration } from '../flights/perseidCalibration'
import { prepareShower } from './index'
import { perseidReference } from './perseidActivity'
import { perseids } from './perseids'

/** Internal empirical study. Keep this module outside the production registry. */
export const perseidDefinition = prepareShower({
  ...perseids,
  singular: 'Perseid',
  classification: 'annual',
  parentBody: perseidReference.parentBody,
  nominalZhr: perseidReference.nominalZhr,
  calibrationVersion: 1,
  primaryPopulationId: 'stream',
  defaults: {
    model: 'empirical',
    minimumMg: perseids.populations[0].mass.minMg,
    emission: 'neutral',
    // Inactive until the corresponding numerical models have been verified.
    profile: 'reference',
    structure: 'intact',
    composition: 'ci',
  },
  massThresholds: [0.022, 0.05, 0.1, 0.2, 1, 10, 100, 1000],
  models: { empirical: perseidCalibration, classical: null, thermal: null },
  guide: {
    constellation: 'Per',
    stars: [],
    streamLabel: 'GMN',
    calendarLabel: 'IMO',
    peakLabel: 'August peak',
  },
  source: {
    label: 'GMN · Perseid flights 2022–24',
    url: 'https://globalmeteornetwork.org/data/',
    license: { label: 'CC BY 4.0', url: perseidReference.license },
    limitations:
      'Constant-speed optical approximation. Faint and exceptional flights use bounded extrapolation. Early light above 120 km is omitted.',
    references: [
      'docs/perseids/README.md',
      'docs/perseids/kinematics.md',
      'docs/perseids/flights.md',
      'docs/perseids/flight-validation.md',
    ],
  },
})
