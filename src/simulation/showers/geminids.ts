import { geminids } from '../arrivals/profile'
import { geminidCalibration } from '../flights/calibration'
import type { ShowerDefinition } from './types'

const numerical = {
  confidence: 'experimental',
  massMg: [0.2, 1e6],
  geocentricKmS: [30, 38],
} as const
const day = (268.74 - 251.46) / 17

export const geminidDefinition: ShowerDefinition = {
  ...geminids,
  name: 'Geminids',
  singular: 'Geminid',
  classification: 'annual',
  parentBody: '(3200) Phaethon',
  nominalZhr: 150,
  calibrationVersion: 1,
  primaryPopulationId: 'stream',
  defaults: {
    model: 'empirical',
    minimumMg: 0.2,
    profile: 'reference',
    structure: 'intact',
    emission: 'geminid',
    composition: 'ci',
  },
  massThresholds: [0.2, 1, 10, 100, 1000],
  models: {
    empirical: geminidCalibration,
    classical: { ...numerical, description: 'Experimental · Drag and mass loss.' },
    thermal: { ...numerical, description: 'Experimental · Heating, evaporation and drag.' },
  },
  guide: {
    constellation: 'Gem',
    stars: [36850, 37826],
    streamLabel: 'GMN',
    calendarLabel: 'IMO',
    peakLabel: 'December peak',
    seasonLabel: 'December 4–20',
    peakDatesLabel: 'December 13–14',
    speedKmS: 35,
    radiantRegion: 'Gemini',
    chicagoUtcMs: Date.UTC(2026, 11, 14, 8),
    calendar: [
      [251.46, 112 + (251.46 - 262.2) / day, 33],
      [262.2, 112, 33],
      [262.2 + day, 113, 33],
      [268.74, 112 + (268.74 - 262.2) / day, 33 - ((268.74 - 262.2) / day - 1) / 5],
    ],
  },
  source: {
    label: 'GMN 2020–21',
    url: 'https://globalmeteornetwork.org/flux/',
    license: { label: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
    limitations:
      'Representative annual activity. Outer tapers, high-mass cutoff and faint-end extrapolation are assumptions. Numerical models are experimental.',
    references: [
      'docs/flux-source.md',
      'docs/kinematics.md',
      'docs/flight-model.md',
      'docs/observed-thermal.md',
      'docs/astronomy.md',
    ],
  },
}
