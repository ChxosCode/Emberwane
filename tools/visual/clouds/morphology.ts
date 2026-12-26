import {
  defaultStructure,
  type Generator,
  type Structure,
} from '../../../src/simulation/clouds/morphology.ts'
import {
  editRegion,
  placeRegion,
  type Weather,
  type Deck,
} from '../../../src/simulation/clouds/weather.ts'
import { artNames } from './art.ts'
import { artStudy, interactionStudy, skyRay, type Settings } from './weather.ts'

// Controlled alternate to CL06. Never adjust the shared weather seed to
// force an edge onto a candidate's path.
export function passingWindow(w: Weather, at: number): Weather {
  const stopped = {
    ...w,
    low: { ...w.low, speed: 24, evolution: 0, heading: 90 },
    high: { ...w.high, evolution: 0 },
  }
  const aim = skyRay({ azimuth: 256.15, altitude: 37, fov: 42 })
  return editRegion(
    placeRegion(stopped, 'low', 'clearing', aim, at),
    w.nextId,
    { radius: 0.24, softness: 0.45 },
    at,
  )
}

export const generators: Record<Generator, string> = {
  original: 'Original',
  sculpted: 'Sculpted',
  cellular: 'Cellular',
  specialized: 'Specialized',
}
export type Side = 'left' | 'right'
type Values = Record<Deck, Structure>
export interface Comparison {
  axis: 'shape' | 'sampling'
  left: Generator
  right: Generator
  structure: Values
  frozen: { side: Side; structure: Values } | null
  isolation: 'both' | Deck
}

export function comparisonSettings(enabled: boolean, previous?: Settings): Comparison {
  return {
    axis: previous?.axis ?? (enabled ? 'shape' : 'sampling'),
    left: previous?.left ?? (enabled ? 'specialized' : 'original'),
    right: previous?.right ?? 'original',
    structure: previous?.structure ?? { low: defaultStructure(), high: defaultStructure() },
    frozen: previous?.frozen ?? null,
    isolation: previous?.isolation ?? 'both',
  }
}

export function changeStructure(s: Settings, deck: Deck, patch: Partial<Structure>) {
  if (Object.values(patch).some((n) => !Number.isFinite(n) || n < 0 || n > 1))
    throw RangeError('Structure must be between 0 and 1')
  s.structure = { ...s.structure, [deck]: { ...s.structure[deck], ...patch } }
}

export function freeze(s: Settings, side: Side | null) {
  s.frozen = side
    ? { side, structure: { low: { ...s.structure.low }, high: { ...s.structure.high } } }
    : null
}

export function swapModels(s: Settings) {
  const { left, right, frozen } = s
  s.left = right
  s.right = left
  if (frozen) s.frozen = { ...frozen, side: frozen.side === 'left' ? 'right' : 'left' }
}

export function setAxis(s: Settings, axis: Comparison['axis']) {
  if (s.axis === axis) return
  Object.assign(s, { axis, method: 'B', other: 'C', split: false, trial: 'reference' })
}

export function profileLabel(s: Settings, side: Side) {
  if (artStudy) return artNames[s.art]
  return generators[s[side]] + (s.frozen?.side === side ? ' · frozen' : '')
}

// The input field never contains an experimental generator. Resolve it
// only at the renderer/worker boundary. Never mutate weather for isolation.
export function resolveField(s: Settings, side: Side): Weather {
  const w = s.field
  if (!w) throw Error('Cloud field unavailable')
  if (interactionStudy && (s.treatment === 'clear' || s.method === 'off'))
    return { ...w, low: { ...w.low, coverage: 0, depth: 0 }, regions: [] }
  const generator = s[side]
  const structure = s.frozen?.side === side ? s.frozen.structure : s.structure
  const field =
    s.isolation === 'both'
      ? w
      : s.isolation === 'low'
        ? { ...w, high: { ...w.high, depth: 0 } }
        : { ...w, low: { ...w.low, depth: 0 } }
  if (artStudy && (s.art === 'revived' || s.art === 'evolved')) {
    return {
      ...field,
      artistic: s.art,
      morphology: { version: 1, generator: 'sculpted', ...structure },
    }
  }
  return generator === 'original'
    ? field
    : { ...field, morphology: { version: 1, generator, ...structure } }
}
