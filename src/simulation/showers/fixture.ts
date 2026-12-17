// Deliberately artificial stress case. Only unit tests and the isolated
// Playwright entry import this module. Nothing here describes a real stream.
import { prepareShower, type ShowerDefinition, type ShowerPopulation } from './index'

export const testSite = { latitudeDeg: -32, longitudeDeg: -15, elevationM: 80 }
export const testEpoch = Date.UTC(2026, 2, 20)
function motion(lon: number, latitudeDeg: number, geocentricKmS: number, maxOffsetDeg: number) {
  return {
    referenceLongitudeDeg: 0,
    sunRelativeLongitudeDeg: lon,
    longitudeDrift: 0.05,
    latitudeDeg,
    latitudeDrift: -0.06,
    geocentricKmS,
    speedDriftKmSPerDeg: 0.04,
    speedSigmaKmS: 0.35,
    coreScaleDeg: maxOffsetDeg / 8,
    haloScaleDeg: maxOffsetDeg / 3,
    haloWeight: 0.15,
    maxOffsetDeg,
  }
}
const populations: readonly ShowerPopulation[] = [
  {
    id: 'slow',
    motion: motion(233, -22, 19, 2),
    mass: { minMg: 2, maxMg: 1e4, index: 1.52 },
    activity: { weight: 1 },
    defaults: { profile: 'mixture', emission: 'depleted' },
  },
  {
    id: 'core',
    motion: motion(178, -44, 43, 4),
    mass: { minMg: 1, maxMg: 2e4, index: 1.86 },
    activity: { weight: 3 },
  },
  {
    id: 'fast',
    motion: motion(111, -53, 69, 8),
    mass: { minMg: 3, maxMg: 8e3, index: 2.1 },
    activity: {
      profile: {
        nodes: [
          [356, 0],
          [358, 0.002],
          [360, 0.001],
          [363, 0.003],
          [366, 0],
        ],
      },
    },
    defaults: { structure: 'mixed', composition: 'enriched' },
  },
]
const support = { confidence: 'synthetic', massMg: [1, 2e4], geocentricKmS: [15, 72] } as const
const fixture: ShowerDefinition = {
  id: 'TEST',
  version: 1,
  name: 'Southern Test Stream',
  singular: 'Southern Test',
  classification: 'synthetic',
  primaryPopulationId: 'core',
  calibrationVersion: 1,
  defaults: {
    model: 'empirical',
    profile: 'reference',
    structure: 'intact',
    emission: 'normal',
    composition: 'depleted',
    minimumMg: 1,
  },
  guide: {
    constellation: 'Cen',
    stars: [71683],
    streamLabel: 'Fixture',
    calendarLabel: 'Test calendar',
    calendar: [
      [354, 148, -40],
      [360, 154, -41],
      [366, 160, -42],
    ],
  },
  source: {
    label: 'Synthetic fixture',
    limitations: 'For automated testing only.',
    references: ['Internal synthetic data'],
  },
  massThresholds: [1, 5, 50, 500],
  commonFlux: {
    nodes: [
      [354, 0],
      [359, 0.005],
      [362, 0.003],
      [366, 0],
    ],
  },
  populations,
  models: {
    empirical: {
      ...support,
      description: 'Synthetic constant-speed pulse.',
      anchors: [
        [-5, 97, 67, 0.59, 3],
        [1, 100, 79, 0.63, 2],
        [7, 108, 91, 0.48, 1],
      ],
      minHeightKm: 55,
      minBeginKm: 88,
      maxHeightKm: 115,
      maxFlightKm: 2000,
      magnitudeSigma: 0.18,
      magnitudeIntercept: 11,
      speedCoefficient: 8,
      massCoefficient: 2.1,
      slantReferenceDeg: 65,
      minAngleDeg: 15,
      beginSlopeKm: 2.8,
      endSlopeKm: 5,
      beginSigmaKm: 2.15,
      endCorrelation: 0.3,
      peakSlope: -0.04,
      peakSigma: 0.14,
    },
    classical: { ...support, description: 'Synthetic drag experiment.' },
    thermal: { ...support, description: 'Synthetic heating experiment.' },
  },
}
export const testShower = prepareShower(fixture)
export const numericalOnlyShower = prepareShower({
  ...fixture,
  calibrationVersion: 2,
  defaults: { ...fixture.defaults, model: 'thermal' },
  models: { ...fixture.models, empirical: null },
})
