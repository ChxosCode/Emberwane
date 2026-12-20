import type { Scenario } from '../scenarios'
import { sampleFlight } from './flightFixture'
import { sampleTrain, sampleRecovery } from './studiesFixture'
import { observationWorkspace, type WorkingSnapshot } from './workspace'

export function sampleWorkspace(
  scenario: Scenario,
  kind: 'flight' | 'train' | 'recovery',
): WorkingSnapshot {
  const base = observationWorkspace(
    scenario,
    scenario.sky.epochUtcMs + 250.125,
    scenario.opening.view,
    1,
  )
  const flight = sampleFlight(scenario, kind !== 'flight')
  const investigation = { flight, drafts: [], train: null, recovery: null }
  if (kind === 'train')
    return { ...base, kind, investigation: { ...investigation, train: sampleTrain(flight.entry) } }
  if (kind === 'recovery')
    return {
      ...base,
      kind,
      investigation: { ...investigation, recovery: sampleRecovery(flight.entry) },
    }
  return { ...base, kind, investigation }
}
