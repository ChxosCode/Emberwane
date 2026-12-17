import { standard1976, type DensityProfile } from '../atmosphere'
import { classicalRates, equivalentDiameterM, referenceBody, type Body } from './body'
import { rk4, type Motion } from './integrator'
import { entryPath, scale, type EntryInput } from './path'
import { propagate, type SolverLimits } from './propagate'

export { referenceLimits, type SolverLimits, type Termination } from './propagate'

export interface SolveOptions extends Partial<SolverLimits> {
  readonly atmosphere?: DensityProfile
  readonly body?: Body
  /** Optional streaming diagnostics. Includes the initial and terminal
   * states, never internal stages, rejected trials or root-finding probes. */
  readonly onSample?: (state: PhysicalState) => void
}

type Rates = ReturnType<typeof classicalRates> & {
  readonly altitudeM: number
  readonly airDensityKgM3: number
}

function snapshot(
  path: ReturnType<typeof entryPath>,
  body: Body,
  state: Motion,
  rates: Rates,
  elapsedS: number,
) {
  const { distanceM, speedMS, massKg } = state
  return Object.freeze({
    ...state,
    elapsedS,
    ...rates,
    positionEcefM: Object.freeze(path.positionAt(distanceM)),
    velocityEcefMS: Object.freeze(scale(path.direction, speedMS)),
    diameterM: equivalentDiameterM(massKg, body.bulkDensityKgM3),
    kineticJ: 0.5 * massKg * speedMS ** 2,
  })
}

export type PhysicalState = ReturnType<typeof snapshot>

/** Integrate one immutable arrival in SI units. The solver retains only
 * endpoints. Callers that want a trace can collect onSample records. */
export function solveEntry(entry: EntryInput, options: SolveOptions = {}) {
  return integrate(entry, options)
}

/** Observation uses the same accepted steps without building a complete
 * diagnostic snapshot of each intermediate state. */
export function solveClassicalMotion(
  entry: EntryInput,
  record: (state: Motion, elapsedS: number, rates: Rates) => void,
  body: Body = referenceBody,
) {
  return integrate(entry, { body }, record)
}

function integrate(
  entry: EntryInput,
  options: SolveOptions,
  record?: (state: Motion, elapsedS: number, rates: Rates) => void,
) {
  const { atmosphere: air = standard1976, body: parameters = referenceBody, onSample } = options
  const { id: entryId, utcMs: entryUtcMs } = entry
  const body = Object.freeze({ ...parameters })
  const path = entryPath(entry)
  const state: Motion = { distanceM: 0, speedMS: path.speedMS, massKg: path.massKg }
  function rates({ distanceM, speedMS, massKg }: Motion): Rates {
    const altitudeM = path.altitudeAt(distanceM)
    const airDensityKgM3 = air.densityAt(altitudeM)
    const { crossSectionM2, dragN, decelerationMS2, massLossKgS, dissipationW } = classicalRates(
      body,
      massKg,
      speedMS,
      airDensityKgM3,
    )
    return {
      altitudeM,
      airDensityKgM3,
      crossSectionM2,
      dragN,
      decelerationMS2,
      massLossKgS,
      dissipationW,
    }
  }
  let acceptedRates = rates(state)
  const initial = snapshot(path, body, state, acceptedRates, 0)
  let final = initial
  const { steps, termination } = propagate(
    path,
    state,
    options,
    (motion, h) => rk4(motion, h, rates, acceptedRates),
    (motion, time, terminal) => {
      if (time) {
        acceptedRates = rates(motion)
        if (terminal || onSample) final = snapshot(path, body, motion, acceptedRates, time)
      }
      record?.(motion, time, acceptedRates)
      onSample?.(final)
    },
  )
  return Object.freeze({
    entryId,
    entryUtcMs,
    body,
    steps,
    termination,
    initial,
    final,
    dissipatedJ: initial.kineticJ - final.kineticJ,
  })
}

export type EntrySolution = ReturnType<typeof solveEntry>
