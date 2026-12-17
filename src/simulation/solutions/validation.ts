import { gmnPhotometry, powerToMagnitude, type LightSummary, type Photometry } from '../photometry'
import { entryPath } from '../physics/path'
import { referenceLimits } from '../physics/propagate'
import { SolverLimitError } from '../physics/solverLimit'
import { validateFragmentation } from '../fragmentation/physics'
import type { FragmentLayout } from '../fragmentation/system'
import {
  field,
  motionStride,
  type FlightSolution,
  type MotionSolution,
  type MotionTrace,
  type Trace,
} from './types'

function requireValid(value: boolean): asserts value {
  if (!value) throw new RangeError('Invalid trajectory')
}

const finite = Number.isFinite
const positive = (n: number) => finite(n) && n > 0
const nonnegative = (n: number) => finite(n) && n >= 0
const terminal = (reason: string) =>
  reason === 'exit' || reason === 'ground' || reason === 'speed-limit' || reason === 'mass-limit'

function validateLight(light: LightSummary, convention: Photometry, start: number, end: number) {
  const inside = (t: number) => finite(t) && t >= start && t <= end
  const { peak, halfMaximum, fwhmS, energy05S, energy95S } = light
  requireValid(
    nonnegative(light.opticalJ) && light.thresholdMag === 6.5 && Array.isArray(light.intervals),
  )
  if (peak !== null) {
    requireValid(
      inside(peak.elapsedS) &&
        positive(peak.opticalW) &&
        finite(peak.altitudeM) &&
        (peak.leftLimit === undefined || peak.leftLimit === true) &&
        peak.absoluteMag === powerToMagnitude(peak.opticalW, convention),
    )
  } else requireValid(light.intervals.length === 0 && !halfMaximum && light.opticalJ === 0)
  for (const interval of halfMaximum === null
    ? light.intervals
    : [...light.intervals, halfMaximum]) {
    requireValid(
      inside(interval.startS) &&
        inside(interval.endS) &&
        interval.endS >= interval.startS &&
        finite(interval.startAltitudeM) &&
        finite(interval.endAltitudeM) &&
        typeof interval.clippedStart === 'boolean' &&
        typeof interval.clippedEnd === 'boolean',
    )
  }
  requireValid(
    fwhmS ===
      (halfMaximum && !halfMaximum.clippedStart && !halfMaximum.clippedEnd
        ? halfMaximum.endS - halfMaximum.startS
        : null),
  )
  requireValid(
    (energy05S === null && energy95S === null) ||
      (energy05S !== null &&
        energy95S !== null &&
        inside(energy05S) &&
        inside(energy95S) &&
        energy05S <= energy95S),
  )
}

type Markers = Pick<
  Trace,
  'evaporationMs' | 'maxTemperatureMs' | 'maxMassLossMs' | 'maxDecelerationMs' | 'maxDissipationMs'
>
function validateMarkers(trace: Markers, start: number, end: number) {
  for (const ms of [
    trace.maxTemperatureMs,
    trace.maxDecelerationMs,
    trace.maxDissipationMs,
    trace.maxMassLossMs,
    trace.evaporationMs,
  ])
    requireValid(ms === null || (finite(ms) && ms >= start && ms <= end))
}

// Validate each contiguous span independently. A transferring parent can own
// only one knot and a daughter begins at that same physical instant.
function validateSpan(
  k: Float64Array,
  stride: number,
  offset: number,
  length: number,
  photometry: Photometry,
) {
  requireValid(
    Number.isSafeInteger(length) &&
      length > 0 &&
      length % stride === 0 &&
      offset + length <= k.length,
  )
  let time = -1,
    distance = 0
  for (let i = offset; i < offset + length; i += stride) {
    for (let j = i; j < i + stride; j++) requireValid(nonnegative(k[j]!))
    requireValid(k[i]! > time && k[i + field.distanceM]! >= distance && k[i + field.speedMS]! > 0)
    if (i > offset) requireValid(k[i + field.speedMS]! <= k[i + field.speedMS - stride]!)
    if (stride !== motionStride) {
      const mass = k[i + field.massKg]!
      requireValid(mass > 0 && (i === offset || mass <= k[i + field.massKg - stride]!))
      if (photometry.id !== 'camo')
        requireValid(k[i + field.opticalW] === k[i + field.dissipationW]! * photometry.efficiency)
    }
    time = k[i]!
    distance = k[i + field.distanceM]!
  }
  requireValid(time <= referenceLimits.maxTimeS)
  return time
}

function validateLayout(trace: Trace | MotionTrace, layout: FragmentLayout, stride: number) {
  const { entry, knots } = trace
  const { budget, events, branches, settings } = layout
  validateFragmentation(settings)
  requireValid(
    trace.model !== 'classical' &&
      Array.isArray(branches) &&
      branches.length > 0 &&
      Array.isArray(events),
  )
  const kg = entry.massMg / 1e6
  requireValid(
    budget.initialKg === kg &&
      nonnegative(budget.vaporizedKg) &&
      nonnegative(budget.residualKg) &&
      Math.abs(budget.vaporizedKg + budget.residualKg - kg) <= kg * 1e-10 &&
      positive(budget.initialJ) &&
      nonnegative(budget.residualJ) &&
      finite(budget.thermalResidualJ) &&
      budget.opticalJ === trace.light.opticalJ,
  )
  const transfers = new Map<string, number>()
  const linked = new Set<string>()
  const ids = new Set<string>()
  let cursor = 0,
    end = -1
  let reason: Trace['termination'] | undefined
  for (const b of branches) {
    requireValid(
      b.offset === cursor &&
        typeof b.id === 'string' &&
        b.id.startsWith(entry.id + '/') &&
        !ids.has(b.id) &&
        positive(b.multiplicity) &&
        positive(b.densityKgM3),
    )
    const start = knots[cursor]!
    if (!cursor) requireValid(b.kind === 'parent' && b.parentId === null && b.multiplicity === 1)
    else {
      requireValid(
        ['remnant', 'fragment', 'grain'].includes(b.kind) &&
          b.parentId !== null &&
          transfers.has(b.parentId),
      )
      const parent = transfers.get(b.parentId)!
      requireValid(
        knots[parent] === start &&
          knots[parent + field.distanceM] === knots[cursor + field.distanceM] &&
          knots[parent + field.speedMS] === knots[cursor + field.speedMS],
      )
      linked.add(b.parentId)
    }
    ids.add(b.id)
    const stop = validateSpan(knots, stride, cursor, b.length, trace.photometry)
    cursor += b.length
    validateLight(b.light, trace.photometry, start, stop)
    validateMarkers(b, entry.utcMs + start * 1000, entry.utcMs + stop * 1000)
    if (b.termination === 'release' || b.termination === 'split')
      transfers.set(b.id, cursor - stride)
    else {
      requireValid(terminal(b.termination))
      if (stop > end) {
        end = stop
        reason = b.termination
      }
    }
  }
  requireValid(cursor === knots.length && reason === trace.termination)
  let prior = 0
  for (const e of events) {
    requireValid(
      ids.has(e.parentId) &&
        ['split', 'dust', 'erosion'].includes(e.kind) &&
        finite(e.elapsedS) &&
        e.elapsedS >= prior &&
        e.elapsedS <= end &&
        finite(e.altitudeM) &&
        nonnegative(e.pressurePa) &&
        nonnegative(e.releasedKg),
    )
    if (e.releasedKg > 0) {
      requireValid(linked.has(e.parentId) && knots[transfers.get(e.parentId)!] === e.elapsedS)
      transfers.delete(e.parentId)
    } else requireValid(e.kind === 'erosion')
    prior = e.elapsedS
  }
  requireValid(!transfers.size)
  return end
}

function validateSamples(trace: Trace | MotionTrace, stride: number) {
  const { knots, entry, termination } = trace
  if (termination === 'time-limit' || termination === 'step-limit')
    throw new SolverLimitError(termination, 'Incomplete flight')
  requireValid(
    terminal(termination) &&
      (trace.layout === undefined || !!trace.layout) &&
      knots instanceof Float64Array &&
      knots.byteLength === knots.buffer.byteLength,
  )
  const path = entryPath(entry)
  requireValid(
    knots[0] === 0 && knots[field.distanceM] === 0 && knots[field.speedMS] === path.speedMS,
  )
  const end = trace.layout
    ? validateLayout(trace, trace.layout, stride)
    : validateSpan(knots, stride, 0, knots.length, trace.photometry)
  validateLight(trace.light, trace.photometry, 0, end)
  return entry.utcMs + 1000 * end
}

export function validateMotionTrace(trace: MotionTrace) {
  const { photometry: p } = trace
  requireValid(
    !('stride' in trace) &&
      (trace.model === 'classical' || trace.model === 'thermal') &&
      p.id === gmnPhotometry.id &&
      p.version === gmnPhotometry.version &&
      p.efficiency === gmnPhotometry.efficiency &&
      p.zeroMagnitudeW === gmnPhotometry.zeroMagnitudeW,
  )
  validateSamples(trace, motionStride)
  requireValid(
    nonnegative(trace.terminalMassKg) &&
      trace.terminalMassKg <= (trace.entry.massMg / 1e6) * (1 + 1e-10),
  )
  if (trace.layout) requireValid(trace.terminalMassKg === trace.layout.budget.residualKg)
}

/** Caller has already matched the diagnostic model, stride and optical
 * convention to the immutable request. */
export function validateDiagnosticTrace(trace: Trace) {
  requireValid(
    trace.stride === field.temperatureK ||
      trace.stride === field.coreTemperatureK ||
      trace.stride === field.coreTemperatureK + 1,
  )
  const endMs = validateSamples(trace, trace.stride)
  requireValid(
    trace.knots[field.massKg] === trace.entry.massMg / 1e6 &&
      typeof trace.extrapolated === 'boolean' &&
      positive(trace.densityKgM3),
  )
  validateMarkers(trace, trace.entry.utcMs, endMs)
}

export function validateTimeline(solution: MotionSolution | FlightSolution) {
  const { onsetMs, peakMs, endMs, peakIntensity, peakMagnitude } = solution
  requireValid(
    finite(onsetMs) &&
      finite(peakMs) &&
      finite(endMs) &&
      onsetMs === solution.entry.utcMs &&
      onsetMs <= peakMs &&
      peakMs <= endMs &&
      nonnegative(peakIntensity) &&
      (peakIntensity === 0 ? peakMagnitude === Infinity : finite(peakMagnitude)),
  )
}
