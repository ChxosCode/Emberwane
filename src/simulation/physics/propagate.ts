import type { Motion } from './integrator'
import type { entryPath } from './path'

export interface SolverLimits {
  /** Nominal fixed RK4 interval. */
  readonly stepS: number
  readonly minMassKg: number
  readonly minSpeedMS: number
  readonly maxTimeS: number
  readonly maxSteps: number
}

export const referenceLimits: SolverLimits = Object.freeze({
  stepS: 0.001,
  minMassKg: 1e-12,
  minSpeedMS: 2500,
  // Any chord confined to this shell is shorter than 2,500 km. Even
  // shallow passages just above the speed cutoff can take several minutes.
  maxTimeS: 1000,
  maxSteps: 1_100_000,
})

export type Termination =
  'mass-limit' | 'speed-limit' | 'ground' | 'exit' | 'time-limit' | 'step-limit'

interface Transition<State> {
  crossed: (start: State, end: State) => boolean
  snap: (state: State) => State
}

type Integrator<State extends Motion> = [
  path: ReturnType<typeof entryPath>,
  initial: State,
  limits: Partial<SolverLimits>,
  trial: (from: State, h: number) => State | null,
  accept: (state: State, elapsedS: number, terminal: boolean) => void,
]

/** An intact body can pass through a regime change and continue. */
export function propagate<State extends Motion>(
  ...args: [...Integrator<State>, transition?: Transition<State> & { halt?: false }]
): { steps: number; termination: Termination }
/** A structural transition ends a segment at the refined trigger instant. */
export function propagate<State extends Motion>(
  ...args: [...Integrator<State>, transition?: Transition<State> & { halt: true }]
): { steps: number; termination: Termination | 'transition' }

// The classical and thermal integrators share one physical clock and
// event policy. A rejected trial returns null and has no observable effects.
export function propagate<State extends Motion>(
  path: ReturnType<typeof entryPath>,
  initial: State,
  limits: Partial<SolverLimits>,
  trial: (from: State, h: number) => State | null,
  accept: (state: State, elapsedS: number, terminal: boolean) => void,
  transition?: Transition<State> & { halt?: boolean },
) {
  const {
    stepS = referenceLimits.stepS,
    minMassKg = referenceLimits.minMassKg,
    minSpeedMS = referenceLimits.minSpeedMS,
    maxTimeS = referenceLimits.maxTimeS,
    maxSteps = referenceLimits.maxSteps,
  } = limits
  if (
    ![stepS, minMassKg, minSpeedMS, maxTimeS].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isSafeInteger(maxSteps) ||
    maxSteps < 1
  )
    throw new RangeError('Invalid integration limits')

  let state = initial
  let elapsedS = 0
  let roundoffS = 0
  let steps = 0
  function stop(s: Motion): Termination | null {
    if (s.distanceM >= path.endDistanceM) return path.endReason
    if (s.massKg <= minMassKg) return 'mass-limit'
    if (s.speedMS <= minSpeedMS) return 'speed-limit'
    return null
  }

  let reason = stop(state)
  accept(state, elapsedS, !!reason)
  while (!reason) {
    // Even an unusually coarse requested step must resolve the atmosphere.
    // A 1 km maximum stage length matches the density table spacing.
    const remaining = maxTimeS - elapsedS
    let h = Math.min(stepS, remaining, 1000 / state.speedMS)
    let next = trial(state, h)
    while (!next) {
      h /= 2
      if (elapsedS + h === elapsedS) throw new RangeError('Integration interval underflow')
      next = trial(state, h)
    }
    reason = stop(next)
    if (reason || transition?.crossed(state, next)) {
      // Re-integrate from the accepted state to the first event, including
      // a change of thermal regime that may precede a physical stop.
      let lo = 0
      for (let i = 0; i < 48; i++) {
        const mid = (lo + h) / 2
        const probe = trial(state, mid)
        if (!probe) throw new RangeError('Unresolved terminal interval')
        const hit = stop(probe)
        if (hit || transition?.crossed(state, probe)) {
          reason = hit
          h = mid
          next = probe
        } else lo = mid
      }
    }
    const crossed = transition?.crossed(state, next)
    if (crossed && transition) next = transition.snap(next)
    // Roundoff can leave an exact crossing just short of the boundary.
    // Snap at most a micrometre in distance or a few ulps of speed/mass
    // before another, unrepresentably short interval would be required.
    if (!reason && path.endDistanceM - next.distanceM <= Math.min(1e-6, path.endDistanceM * 1e-11))
      reason = path.endReason
    if (!reason && next.massKg <= minMassKg * (1 + 8 * Number.EPSILON)) reason = 'mass-limit'
    if (!reason && next.speedMS <= minSpeedMS * (1 + 8 * Number.EPSILON)) reason = 'speed-limit'
    if (reason === path.endReason) next = { ...next, distanceM: path.endDistanceM }
    if (reason === 'speed-limit') next = { ...next, speedMS: minSpeedMS }
    if (reason === 'mass-limit') next = { ...next, massKg: minMassKg }
    // Compensated summation keeps an integer number of nominal steps from
    // turning into one extra almost-zero step at a time limit.
    const interval = h - roundoffS
    const time = h === remaining ? maxTimeS : Math.min(maxTimeS, elapsedS + interval)
    if (time <= elapsedS) throw new RangeError('Integration interval underflow')
    roundoffS = time - elapsedS - interval
    state = next
    elapsedS = time
    steps++
    // Splitting is a physical state transfer. Only the accepted, refined
    // sample may start a new body. A coincident physical cutoff wins.
    if (!reason && crossed && transition?.halt) {
      accept(state, elapsedS, true)
      return { steps, termination: 'transition' as const }
    }
    if (!reason && elapsedS >= maxTimeS) reason = 'time-limit'
    if (!reason && steps >= maxSteps) reason = 'step-limit'
    accept(state, elapsedS, !!reason)
  }
  return { steps, termination: reason }
}
