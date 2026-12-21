import type { LandscapeId } from '../../src/landscapes/registry'
import type { Scenario } from '../../src/scenarios'
import { createMeteor, type MeteorValues } from '../../src/scenarios/meteors'
import { valid } from '../../src/scenarios/meteors/fixture'
import { destination } from '../../src/scenarios/meteors/placement'
import { breakupDefaults } from '../../src/simulation/fragmentation/settings'
import { companion, primary, revised, winter } from './authored'
import { guideScenario } from './guideScenario'

// Synthetic stress experiments. The first entry replaces the Chicago crossing.
// Additional sources use independent relative clocks, including simultaneous ones.
const { site, epoch, values } = winter
const offsetMs = winter.entry.utcMs - epoch
export const lightingPeakMs = epoch + 8297 // nearest ms for the intact 1 kg trial

function event(index: number, name: string, bearing?: number, lag = 0): MeteorValues {
  return {
    ...values,
    name,
    id: index === 0 ? primary : index === 1 ? companion : `authored:beam${index}`,
    role: index === 0 ? 'replacement' : 'addition',
    time: index === 0 ? values.time : { kind: 'relative', offsetMs: offsetMs + lag },
    ...(bearing !== undefined && { placement: destination(site, bearing, 105) }),
    profile: 'reference',
    experiment: { ...values.experiment, massMg: 1e6 },
    spectrum: null,
    appearance: null,
    breakup: null,
  }
}

function collection(
  landscapeId: LandscapeId,
  azimuth: number,
  entries: MeteorValues[],
  rate: 0.25 | 1 = 1,
): Scenario {
  const basis = guideScenario()
  return revised(basis, {
    sky: { ...basis.sky, landscapeId },
    presentation: { ...basis.presentation, paths: false, enhanced: false },
    opening: {
      view: { azimuth, altitude: 16, fov: 72 },
      time: { kind: 'relative', offsetMs: offsetMs - (rate === 1 ? 2500 : 500) },
      autoplay: false,
      rate,
    },
    meteors: entries.map((v) => valid(createMeteor(v, epoch)).definition),
  })
}

function ring(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const bearing = (i * 360) / count
    return event(i, `Bearing ${bearing}°`, bearing)
  })
}

export const lightingReferences = {
  D01: () => collection('open-prairie', 350, [event(0, 'Original path')]),
  D02: () => collection('open-prairie', 0, [event(0, 'North', 0), event(1, 'South', 180)]),
  D03: () => collection('mountain-valley', 275, [event(0, 'East', 90), event(1, 'West', 270, 300)]),
  D04: () =>
    collection('open-prairie', 0, [
      {
        ...event(0, 'Magnesium lines', 348),
        spectrum: { kind: 'lines', settings: { sodium: 0, iron: 0, lines: 1, evolution: false } },
      },
      {
        ...event(1, 'Sodium lines', 12),
        spectrum: { kind: 'lines', settings: { sodium: 2, iron: 0, lines: 1, evolution: false } },
      },
    ]),
  D05: () =>
    collection(
      'mountain-valley',
      0,
      [348, 12].map((bearing, i) => ({
        ...event(i, i === 0 ? 'Western breakup' : 'Eastern breakup', bearing),
        breakup: { ...breakupDefaults('combined'), threshold: 50, bins: 8, batches: 8 },
      })),
      0.25,
    ),
  D06: () => {
    const hidden = event(0, 'Behind the ridge')
    return collection('mountain-valley', 180, [
      {
        ...hidden,
        placement: destination(site, 180, 375),
        // Exaggerate the scattered sky contribution above the obstructed head.
        experiment: { ...hidden.experiment, efficiencyPercent: 5 },
      },
    ])
  },
  D07: () => collection('mountain-valley', 90, ring(4)),
  D08: () => collection('open-prairie', 0, ring(32)),
}

export const lightingTitles = {
  D01: 'Single fireball',
  D02: 'North and south',
  D03: 'Two flashes over the valley',
  D04: 'Magnesium and sodium',
  D05: 'Twin breakups at quarter speed',
  D06: 'Beyond the ridge',
  D07: 'Four directions',
  D08: 'Thirty-two simultaneous fireballs',
} satisfies Record<keyof typeof lightingReferences, string>
