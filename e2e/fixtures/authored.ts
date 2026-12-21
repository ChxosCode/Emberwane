// Shared test inputs only. Keep the measurements independent from the builders.
// Any change to a pin needs a science review, never an automatic refresh.
import { createScenario, type Scenario, type ScenarioValues } from '../../src/scenarios'
import { createMeteor, type MeteorValues } from '../../src/scenarios/meteors'
import { referenceMeteor, valid } from '../../src/scenarios/meteors/fixture'
import { destination } from '../../src/scenarios/meteors/placement'
import { breakupDefaults } from '../../src/simulation/fragmentation/settings'
import { guideScenario } from './guideScenario'

export const winter = referenceMeteor()
const summer = referenceMeteor('PER')
const { site, epoch, values } = winter
export const primary = values.id
export const companion = 'authored:companion'
const fixed: MeteorValues = {
  ...values,
  profile: 'reference',
  breakup: null,
  spectrum: null,
  appearance: null,
}
const copy = (id: MeteorValues['id'], offsetMs: number): MeteorValues => ({
  ...fixed,
  id,
  role: 'addition',
  time: { kind: 'relative', offsetMs },
})

export function revised(sky: ScenarioValues, changes: Partial<ScenarioValues> = {}): Scenario {
  const result = createScenario({
    sky: sky.sky,
    presentation: sky.presentation,
    opening: sky.opening,
    ...(sky.meteors && { meteors: sky.meteors }),
    ...changes,
  })
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result.scenario
}

function sky(entries: MeteorValues[], summerSky = false) {
  const basis = guideScenario(summerSky ? 'watchPerseids' : 'watch')
  return revised(basis, {
    meteors: entries.map((event) => valid(createMeteor(event, basis.sky.epochUtcMs)).definition),
  })
}
function collection(count: number, costly = false) {
  return sky(
    Array.from({ length: count }, (_, index) => ({
      ...copy(
        ('authored:slot' + String(index + 1).padStart(2, '0')) as MeteorValues['id'],
        6533 + 5000 * index,
      ),
      name: 'Pass ' + (index + 1),
      ...(index === 0 && { role: 'replacement' as const }),
      ...(costly && { breakup: { ...breakupDefaults('combined'), bins: 8, batches: 8 } }),
    })),
  )
}

export const references = {
  A01: () => sky([fixed]),
  A02: () =>
    sky(
      [
        {
          ...fixed,
          source: summer.values.source,
          time: summer.values.time,
          experiment: summer.values.experiment,
        },
      ],
      true,
    ),
  A03: () => {
    const pair = sky([
      { ...fixed, name: 'Twin' },
      { ...copy(companion, 6533), name: 'Twin' },
    ])
    return revised(pair, {
      sky: { ...pair.sky, conditions: { ...pair.sky.conditions, observerSeed: 7 } },
    })
  },
  A04: () => sky([{ ...fixed, breakup: breakupDefaults('combined') }]),
  A05: () => sky([{ ...fixed, appearance: values.appearance, spectrum: values.spectrum }]),
  A06: () =>
    sky([
      {
        ...fixed,
        placement: destination(site, 0, 300),
        time: { kind: 'relative', offsetMs: 59500 },
      },
      {
        ...copy('authored:horizon', 119500),
        placement: destination(site, 0, 670),
        experiment: { ...fixed.experiment, massMg: 31600 },
      },
    ]),
  A07: () => {
    const hidden = sky([
      { ...fixed, experiment: { ...fixed.experiment, efficiencyPercent: 0 } },
      { ...copy('authored:ridge', 12533), placement: destination(site, 180, 600) },
      { ...copy('authored:earth', 18533), placement: destination(site, 0, 1500) },
    ])
    return revised(hidden, { sky: { ...hidden.sky, landscapeId: 'mountain-valley' } })
  },
  A08: () =>
    sky([
      fixed,
      {
        ...copy('authored:summer', 15533),
        source: summer.values.source,
        experiment: summer.values.experiment,
      },
    ]),
  A09: () => sky([fixed, copy(companion, 6983), copy('authored:early', -2123)]),
  A10: () => collection(32),
}
export type Reference = keyof typeof references
export const overBudget = () => collection(5, true)
export const startUtc = epoch
