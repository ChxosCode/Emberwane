import { standard1976 } from '../atmosphere'
import { SolverLimitError } from '../physics/solverLimit'
import { opticalSample, type Photometry } from '../photometry'
import type { entryPath } from '../physics/path'
import { propagate, referenceLimits, type Termination } from '../physics/propagate'
import { thermalRates, type ThermalSettings } from '../physics/thermal'
import { thermalStep, type Phase, type ThermalMotion, type Rates } from '../physics/thermalStep'
import type { BranchKind } from './types'

export interface SegmentState extends ThermalMotion {
  /** Cumulative drag work (J) or incident heat (J/m²) since the last trigger. */
  readonly integral?: number
}

const STRIDE = 10
// Limit diagnostic arrays and the following merge cost over the whole
// event, even for a high-resolution experiment on a long grazing pass.
const MAX_STEPS = 384_000
export const T0 = 280

/** Integrate one representative on the root's ray. An erosion onset can
 * start a new trigger integral without changing the body's mass or adding
 * a duplicate knot. All timestamps and distances remain root-relative. */
export function thermalSegment(
  kind: BranchKind,
  path: ReturnType<typeof entryPath>,
  physical: ThermalSettings,
  photometry: Photometry,
  initial: Phase,
  birthS: number,
  stepS: number,
  work: { steps: number },
) {
  const m = physical.material
  const cp = m.specificHeatJKgK
  // Preserve the 3E cutoff for the parent. Grains and small daughters stop
  // at a millionth of their initial mass, clamped to 10^-21–10^-12 kg.
  const minMassKg =
    kind === 'parent'
      ? referenceLimits.minMassKg
      : Math.min(referenceLimits.minMassKg, Math.max(1e-21, initial.massKg * 1e-6))
  let buffer = new Float64Array(STRIDE * (kind === 'grain' ? 256 : 2048))
  let used = 0
  let elapsedS = birthS
  let state: SegmentState = {
    ...initial,
    heatingJ: 0,
    radiationJ: 0,
    carriedJ: 0,
    opticalJ: 0,
    usedExtrapolation: false,
  }
  function evaluate(p: Phase): Rates {
    const altitudeM = path.altitudeAt(p.distanceM)
    const airDensityKgM3 = standard1976.densityAt(altitudeM)
    const physics = thermalRates(physical, p, airDensityKgM3)
    return {
      altitudeM,
      airDensityKgM3,
      physics,
      optical: opticalSample(photometry, p.massKg, p.speedMS, physics.dissipationW),
      carriedW: cp * (p.temperatureK - T0) * physics.massLossKgS,
    }
  }
  let first = evaluate(state)
  function record() {
    if (used === buffer.length) {
      const larger = new Float64Array(buffer.length * 2)
      larger.set(buffer)
      buffer = larger
    }
    buffer[used++] = elapsedS
    buffer[used++] = state.distanceM
    buffer[used++] = state.speedMS
    buffer[used++] = state.massKg
    buffer[used++] = first.physics.decelerationMS2
    buffer[used++] = first.physics.massLossKgS
    buffer[used++] = first.physics.dissipationW
    buffer[used++] = first.optical.opticalW
    buffer[used++] = state.temperatureK
    buffer[used++] = state.opticalJ
  }
  record()

  function pressure(p: SegmentState) {
    return m.dragCoefficient * standard1976.densityAt(path.altitudeAt(p.distanceM)) * p.speedMS ** 2
  }
  function integrate(
    trigger?: (p: SegmentState) => boolean,
    untilS = referenceLimits.maxTimeS,
    integral?: 'drag' | 'incident',
  ): Termination | 'transition' {
    // Physical cutoffs always take precedence, even at birth.
    if (state.speedMS <= referenceLimits.minSpeedMS) return 'speed-limit'
    if (state.massKg <= minMassKg) return 'mass-limit'
    if (integral) state = { ...state, integral: 0 }
    if (trigger?.(state)) return 'transition'
    const begin = elapsedS
    if (begin >= referenceLimits.maxTimeS) return 'time-limit'
    if (begin >= untilS) return 'transition'
    const maxTimeS = untilS - begin
    function trial(from: SegmentState, h: number): SegmentState | null {
      if (!integral) return thermalStep(physical, evaluate, from, h, first)
      // Accumulate drag work or incident heating per area using the four
      // RK stages. Trial-local accumulation leaves rejected steps invisible.
      const flux = (r: Rates, p: Phase) =>
        integral === 'drag'
          ? r.physics.dragN * p.speedMS
          : r.physics.heatingW / r.physics.crossSectionM2
      let dose = flux(first, from),
        stage = 1
      const next = thermalStep(
        physical,
        (p) => {
          const r = evaluate(p)
          dose += (++stage === 4 ? 1 : 2) * flux(r, p)
          return r
        },
        from,
        h,
        first,
      )
      return next && { ...next, integral: (from.integral ?? 0) + (h * dose) / 6 }
    }
    const result = propagate(
      path,
      state,
      { minMassKg, stepS, maxTimeS },
      trial,
      (step, time) => {
        if (time === 0) return
        state = step
        first = evaluate(step)
        const current = time === maxTimeS ? untilS : begin + time
        if (current <= elapsedS) throw new RangeError('Fragment interval underflow')
        elapsedS = current
        if (++work.steps > MAX_STEPS)
          throw new SolverLimitError('step-limit', 'Fragment calculation exceeded its step budget')
        record()
      },
      trigger ? { crossed: (_, next) => trigger(next), snap: (p) => p, halt: true } : undefined,
    )
    return result.termination === 'time-limit' && untilS < referenceLimits.maxTimeS
      ? 'transition'
      : result.termination
  }

  return {
    integrate,
    pressure,
    get state() {
      return state
    },
    get elapsedS() {
      return elapsedS
    },
    get altitudeM() {
      return first.altitudeM
    },
    takeKnots() {
      const knots = buffer.slice(0, used)
      buffer = new Float64Array(0)
      return knots
    },
  }
}
