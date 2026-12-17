import type { FlightSolution } from '../solutions'
import { evaporated, fractionation, scaleInventory } from './fractionation'
import { sumInventory, validateComposition } from './profiles'
import {
  elements,
  type CompositionBranch,
  type CompositionModel,
  type CompositionSettings,
  type Inventory,
} from './types'

export * from './types'
export * from './profiles'

const empty = () => ({ sodium: 0, magnesium: 0, iron: 0, other: 0 })
function add(sum: ReturnType<typeof empty>, amount: Inventory) {
  for (const i of elements) sum[i] += amount[i]
}

function transfers(b: CompositionBranch) {
  return b.termination === 'split' || b.termination === 'release'
}

/** Resolve one diagnostic Thermal solution. Solids are inherited from the
 * exact last accepted parent knot, even if its endpoint isn't sampleable.
 * No extra columns, secondary integration or frame history are needed. */
export function compileComposition(
  solution: FlightSolution,
  input: CompositionSettings,
): CompositionModel {
  if (solution.branchId || (solution.model !== 'thermal' && solution.model !== 'experiment'))
    throw new RangeError('Composition requires a whole Thermal flight or thermal experiment')
  const settings = validateComposition(input)
  const entryId = solution.entry.id
  const byId = new Map<string, CompositionBranch>()
  const branches: CompositionBranch[] = []
  const vaporizedMg = empty()
  const residualMg = empty()
  const sources = solution.system?.branches ?? [
    {
      id: entryId,
      kind: 'parent' as const,
      parentId: null,
      multiplicity: 1,
      startMs: solution.onsetMs,
      endMs: solution.endMs,
    },
  ]
  for (const source of sources) {
    const { id, kind, parentId, multiplicity, startMs, endMs } = source
    const track = solution.system ? solution.system.component?.(id) : solution
    const history = track?.ablation
    if (!history || track.termination === 'extinction')
      throw new RangeError('Composition requires a diagnostic mass history')
    const parent = parentId && byId.get(parentId)
    if (parentId !== null && (!parent || !transfers(parent) || parent.endMs !== startMs))
      throw new RangeError('Missing or mismatched composition parent')
    const remaining = parent ? parent.terminalMg : settings.fractions
    const initialMg = Object.freeze(
      scaleInventory(remaining, history.initialMg / sumInventory(remaining)),
    )
    const solve = fractionation(initialMg, settings.preferences)
    const terminalMg = Object.freeze(solve(history.terminalMg / history.initialMg, 0).solidMg)
    const branch: CompositionBranch = {
      id,
      kind,
      parentId,
      multiplicity,
      startMs,
      endMs,
      termination: track.termination,
      initialMg,
      terminalMg,
      vaporizedMg: Object.freeze(evaporated(initialMg, terminalMg)),
      sample(utcMs) {
        const state = history.sample(utcMs)
        if (!state) return null
        const { solidMg, rateMgS } = solve(state.massMg / history.initialMg, state.massLossMgS)
        return { solidMg, releasedMg: evaporated(initialMg, solidMg), rateMgS }
      },
      emission(utcMs) {
        const state = history.sample(utcMs)
        if (!state) return null
        const { speedKmS, dissipationKW, opticalW, massMg, massLossMgS } = state
        const { rateMgS } = solve(massMg / history.initialMg, massLossMgS)
        return { rateMgS, speedKmS, dissipationKW, opticalW }
      },
    }
    add(vaporizedMg, branch.vaporizedMg)
    if (!transfers(branch)) add(residualMg, terminalMg)
    branches.push(Object.freeze(branch))
    byId.set(id, branch)
  }
  const root = branches[0]!
  return {
    solution,
    entryId,
    settings,
    initialMg: root.initialMg,
    branches: Object.freeze(branches),
    budget: { vaporizedMg: Object.freeze(vaporizedMg), residualMg: Object.freeze(residualMg) },
    sample(utcMs, branchId) {
      if (branchId) return byId.get(branchId)?.sample(utcMs) ?? null
      if (branches.length === 1) return root.sample(utcMs)
      if (!(utcMs >= solution.onsetMs && utcMs <= solution.endMs)) return null
      const solidMg = empty(),
        releasedMg = empty(),
        rateMgS = empty()
      for (const branch of branches) {
        if (utcMs < branch.startMs) continue
        const state = branch.sample(utcMs)
        if (state) {
          add(solidMg, state.solidMg)
          add(releasedMg, state.releasedMg)
          add(rateMgS, state.rateMgS)
        } else {
          // Evaporated mass remains in the ledger forever. Count the
          // terminal solids only if no descendant has taken ownership.
          add(releasedMg, branch.vaporizedMg)
          if (!transfers(branch)) add(solidMg, branch.terminalMg)
        }
      }
      return { solidMg, releasedMg, rateMgS }
    },
  }
}
