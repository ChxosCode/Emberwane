import { lightingReferences } from '../../../e2e/fixtures/lighting'
import { resolveMeteorSet } from '../../../src/scenarios/meteors'
import { createArrivals, entryRegion } from '../../../src/simulation/arrivals'
import type { EmissionSource } from '../../../src/simulation/emission/composition'
import {
  numericalSolution,
  solveTrace,
  type FlightSolution,
} from '../../../src/simulation/solutions'
export { createInteractionFlash, type InteractionFlash } from '../../../src/renderer/clouds/flashes'

// Only the worker-side inspection needs these diagnostic histories.
type Event = { solution: FlightSolution; emission: EmissionSource | null }
let twins: readonly Event[] | undefined
export function twinEvents(): readonly Event[] {
  if (twins) return twins
  const scene = lightingReferences.D02()
  const resolved = resolveMeteorSet(scene.meteors, scene.sky.epochUtcMs)
  if (!resolved.ok) throw Error('Cannot reproduce the twin fireballs')
  twins = resolved.value.events.map(({ definition, incident }) => {
    if (definition.spectrum || definition.breakup) throw Error('Unexpected twin configuration')
    const solution = numericalSolution(
      solveTrace(incident, 'experiment', definition.experiment, { profile: definition.profile }),
    )
    return { solution, emission: null }
  })
  return twins
}

let generated: FlightSolution | undefined
export function generatedFlight(): FlightSolution {
  if (generated) return generated
  const { sky } = lightingReferences.D02()
  const start = 1797235560000
  const entry = createArrivals(sky.seed)
    .between(start, start + 10000, entryRegion(sky.site, 150))
    .find((e) => e.id === 'GEM.1.v1.837294.stream.2z03l0.1.11.2')
  if (!entry) throw Error('Missing CL52 Geminid')
  generated = numericalSolution(solveTrace(entry, 'thermal', undefined, { profile: 'reference' }))
  return generated
}
