import { ecefToGeodetic } from '../../astronomy/earth'
import type { EntryInput } from '../physics/path'
import { standard1976 } from '../atmosphere'
import { analyzeLight, type LightPoint, type LightSummary, type Photometry } from '../photometry'
import { RayLightPoint } from '../photometry/lightCurve'
import { equivalentDiameterM } from '../physics/body'
import { entryPath } from '../physics/path'
import type { Termination } from '../physics/propagate'
import type { ThermalMaterial } from '../physics/thermal'
import { ablationHistory, interpolate, lerp, previousUtc } from '../solutions/interpolation'
import {
  field,
  motionStride,
  type FlightSolution,
  type FlightSample,
  type MotionSolution,
  type MotionTrace,
  type MotionSample,
  type Trace,
} from '../solutions/types'
import { fragmentFlight } from './physics'
import type {
  BranchEnd,
  BranchInfo,
  FlightBranch,
  FlightSystem,
  FragmentSettings,
  PhysicalBranch,
  PhysicalSystem,
} from './types'

// The final column of the uniform-temperature integrator is the accumulated
// optical energy of *one* body since birth. This is not a core temperature.
const STRIDE = 10
export { STRIDE as fragmentStride }
const JOULES = 9
const transfers = (t: BranchEnd) => t === 'split' || t === 'release'
type Markers = Pick<
  Trace,
  'maxDecelerationMs' | 'maxMassLossMs' | 'maxTemperatureMs' | 'maxDissipationMs' | 'evaporationMs'
>
interface PackedBranch extends BranchInfo, Markers {
  readonly offset: number
  readonly length: number
  readonly light: LightSummary
}

export interface FragmentLayout extends Pick<PhysicalSystem, 'events' | 'budget'> {
  readonly settings: FragmentSettings
  readonly branches: readonly PackedBranch[]
}

function summarizeBranch(
  physical: PhysicalBranch,
  entry: EntryInput,
  photometry: Photometry,
  path: ReturnType<typeof entryPath>,
) {
  const { knots: k, multiplicity: n, ...meta } = physical
  const points: LightPoint[] = []
  let decel = 0,
    loss = 0,
    temp = 0,
    power = 0,
    evaporationMs: number | null = null
  const utc = (row: number) => {
    const time = entry.utcMs + 1000 * k[row]!
    return row > 0 && row === k.length - STRIDE && transfers(meta.termination)
      ? previousUtc(time)
      : time
  }
  const size = k.length
  for (let i = 0; i < size; i += STRIDE) {
    const elapsedS = k[i]!
    const lossRate = k[i + field.massLossKgS]!
    if (lossRate > k[loss + field.massLossKgS]!) loss = i
    if (k[i + field.decelerationMS2]! > k[decel + field.decelerationMS2]!) decel = i
    if (k[i + field.temperatureK]! > k[temp + field.temperatureK]!) temp = i
    if (k[i + field.dissipationW]! > k[power + field.dissipationW]!) power = i
    if (evaporationMs === null && n * lossRate >= 1e-9) {
      const a = i - STRIDE
      if (a < 0) evaporationMs = utc(i)
      else {
        const previous = n * k[a + field.massLossKgS]!
        const fraction = (1e-9 - previous) / (n * lossRate - previous)
        evaporationMs = entry.utcMs + 1000 * lerp(k[a]!, elapsedS, fraction)
      }
    }
    points.push(
      new RayLightPoint(
        elapsedS,
        k[i + field.distanceM]!,
        n * k[i + field.opticalW]!,
        n * k[i + JOULES]!,
        path.altitudeAt,
      ),
    )
  }
  const summary = analyzeLight(points, photometry, 6.5)
  // The transferring branch owns the left limit but the daughters own the
  // sample at the transition. Never center a peak jump on a retired body.
  const light =
    transfers(meta.termination) && summary.peak?.elapsedS === k[size - STRIDE]!
      ? { ...summary, peak: { ...summary.peak, leftLimit: true as const } }
      : summary
  return {
    ...meta,
    multiplicity: n,
    light,
    maxDecelerationMs: utc(decel),
    maxMassLossMs: utc(loss),
    maxTemperatureMs: utc(temp),
    maxDissipationMs: utc(power),
    evaporationMs,
  }
}

// At a knot supplied by a sibling, integrate the linear power ramp inside
// this segment and normalize its area to that interval's actual RK4 energy.
function cumulative(k: Float64Array, a: number, b: number, f: number) {
  if (f === 0) return k[a + JOULES]!
  if (f === 1) return k[b + JOULES]!
  const p = k[a + field.opticalW]!,
    q = k[b + field.opticalW]!
  const fraction = p + q > 0 ? (f * ((2 - f) * p + f * q)) / (p + q) : f
  return lerp(k[a + JOULES]!, k[b + JOULES]!, Math.min(1, fraction))
}

/** Merge all distinct solver instants AND interpolated peaks. Between
 * consecutive times every component has linear optical power. The maximum
 * of their sum must therefore be a knot or a one-sided limit. */
function aggregate(
  physical: PhysicalSystem,
  branches: readonly PackedBranch[],
  entry: EntryInput,
  photometry: Photometry,
  path: ReturnType<typeof entryPath>,
) {
  const capacity = physical.branches.reduce((n, b) => n + b.knots.length / STRIDE + 1, 0)
  const times = new Float64Array(capacity)
  let count = 0
  const pending = physical.branches
    .map(({ knots: k }, i) => {
      const branch = branches[i]!
      for (let row = 0; row < k.length; row += STRIDE) times[count++] = k[row]!
      if (branch.light.peak) times[count++] = branch.light.peak.elapsedS
      const last = k.length - STRIDE
      const { between } = interpolate(
        { entry, photometry, light: branch.light, knots: k, stride: STRIDE },
        branch.multiplicity,
      )
      return { branch, k, between, start: k[0]!, end: k[last]!, last, a: 0 }
    })
    .sort((a, b) => a.start - b.start)
  const sorted = times.subarray(0, count).sort()
  const final = sorted[count - 1]!
  let next = 0,
    spentJ = 0,
    previousJ = 0
  let maxLoss = -1,
    maxDissipation = -1,
    maxMassLossMs = entry.utcMs,
    maxDissipationMs = entry.utcMs
  let evaporationMs: number | null = null
  const points: LightPoint[] = []
  const live: typeof pending = []
  for (let i = 0; i < count; i++) {
    const t = sorted[i]!
    if (i && t === sorted[i - 1]) continue
    while (next < pending.length && pending[next]!.start <= t) live.push(pending[next++]!)
    let before = 0,
      after = 0,
      opticalJ = spentJ,
      loss = 0,
      dissipation = 0
    let distance = -1,
      priorDistance = -1,
      furthest = 0
    let keep = 0
    for (const item of live) {
      const { k, branch, between, start, last, end } = item
      const n = branch.multiplicity
      while (item.a + STRIDE < last && k[item.a + STRIDE]! <= t) item.a += STRIDE
      const a = item.a,
        b = Math.min(a + STRIDE, last)
      const point = between(a, b, t)
      furthest = Math.max(furthest, point.distanceM)
      opticalJ += n * cumulative(k, a, b, point.f)
      if (start < t) {
        before += point.opticalW
        if (point.opticalW > 0) priorDistance = Math.max(priorDistance, point.distanceM)
      }
      if (t < end || (end === final && !transfers(branch.termination))) {
        after += point.opticalW
        if (point.opticalW > 0) distance = Math.max(distance, point.distanceM)
        loss += n * lerp(k[a + field.massLossKgS]!, k[b + field.massLossKgS]!, point.f)
        dissipation += n * lerp(k[a + field.dissipationW]!, k[b + field.dissipationW]!, point.f)
      }
      if (t === end) spentJ += branch.light.opticalJ
      else live[keep++] = item
    }
    live.length = keep
    if (loss > maxLoss) {
      maxLoss = loss
      maxMassLossMs = entry.utcMs + 1000 * t
    }
    if (dissipation > maxDissipation) {
      maxDissipation = dissipation
      maxDissipationMs = entry.utcMs + 1000 * t
    }
    if (evaporationMs === null && loss >= 1e-9) evaporationMs = entry.utcMs + t * 1000
    // Clamp only roundoff in nearly coincident knots and at exhausted tails.
    previousJ =
      t === final
        ? physical.budget.opticalJ
        : Math.min(physical.budget.opticalJ, Math.max(previousJ, opticalJ))
    const point = new RayLightPoint(
      t,
      distance >= 0 ? distance : furthest,
      after,
      previousJ,
      path.altitudeAt,
    )
    if (i && before !== after) {
      point.beforeJumpW = before
      if (priorDistance >= 0) point.beforeJumpAltitudeM = path.altitudeAt(priorDistance)
    }
    points.push(point)
  }
  return {
    light: analyzeLight(points, photometry, 6.5, false),
    maxMassLossMs,
    maxDissipationMs,
    maxDecelerationMs: null,
    maxTemperatureMs: null,
    evaporationMs,
  }
}

/** Worker-only preparation. Pack every component into one transferable
 * buffer. Compact and diagnostic variants use identical trajectory samples. */
export function systemTrace(
  entry: EntryInput,
  material: ThermalMaterial,
  grainDensityKgM3: number,
  settings: FragmentSettings,
  photometry: Exclude<Photometry, { id: 'camo' }>,
  compact: boolean,
) {
  const physical = fragmentFlight(entry, material, settings, {
    efficiency: photometry.efficiency,
    grainDensityKgM3,
  })
  const path = entryPath(entry)
  const stride = compact ? motionStride : STRIDE
  let size = 0,
    last = -1
  let termination: Termination | null = null,
    interrupted: Termination | null = null
  const branches: PackedBranch[] = physical.branches.map((branch) => {
    const { knots: k, termination: end } = branch
    if (k.length === 0 || k.length % STRIDE) throw new Error('Invalid fragment samples')
    if (end === 'time-limit' || end === 'step-limit') interrupted = end
    if (end !== 'split' && end !== 'release' && k[k.length - STRIDE]! > last) {
      last = k[k.length - STRIDE]!
      termination = end
    }
    const offset = size,
      length = (k.length / STRIDE) * stride
    size += length
    return { ...summarizeBranch(branch, entry, photometry, path), offset, length }
  })
  if (!termination) throw new Error('No terminal fragment')
  const knots = new Float64Array(size)
  for (const [i, { knots: k }] of physical.branches.entries()) {
    const base = branches[i]!.offset
    if (!compact) knots.set(k, base)
    else
      for (let j = 0, row = base; j < k.length; j += STRIDE, row += motionStride) {
        knots[row] = k[j]!
        knots[row + 1] = k[j + field.distanceM]!
        knots[row + 2] = k[j + field.speedMS]!
        knots[row + 3] = k[j + field.opticalW]!
      }
  }
  const layout: FragmentLayout = {
    settings: { ...settings },
    events: physical.events,
    budget: physical.budget,
    branches,
  }
  // Keep a no-op trigger's original optical landmarks.
  const summary =
    branches.length === 1 ? branches[0]! : aggregate(physical, branches, entry, photometry, path)
  return {
    knots,
    stride,
    layout,
    termination: interrupted ?? (termination as Termination),
    light: summary.light,
    maxTemperatureMs: summary.maxTemperatureMs,
    maxDecelerationMs: summary.maxDecelerationMs,
    maxDissipationMs: summary.maxDissipationMs,
    maxMassLossMs: summary.maxMassLossMs,
    evaporationMs: summary.evaporationMs,
  }
}

type Knot = NonNullable<ReturnType<ReturnType<typeof interpolate>['locate']>>
function rehydrate(trace: Trace | MotionTrace, layout: FragmentLayout) {
  const { entry, photometry, light } = trace
  const { settings, events, budget } = layout
  const onsetMs = entry.utcMs
  const peak = light.peak
  const peakAt = entry.utcMs + 1000 * (peak?.elapsedS ?? 0)
  const peakMs = peak?.leftLimit ? Math.max(onsetMs, previousUtc(peakAt)) : peakAt
  const peakIntensity = (peak?.opticalW ?? 0) / photometry.zeroMagnitudeW
  const eventPeak =
    peak && layout.branches.length > 1 ? { utcMs: peakMs, elapsedS: peak.elapsedS } : undefined
  const tracks = layout.branches.map((branch) => {
    const { offset, length, light, ...info } = branch
    const k = trace.knots.subarray(offset, offset + length)
    if (k.length !== length) throw new RangeError('Invalid fragment buffer')
    const encoding = 'stride' in trace ? { stride: trace.stride } : {}
    const sampler = interpolate(
      { entry, light, photometry, knots: k, ...encoding },
      branch.multiplicity,
      transfers(branch.termination),
      eventPeak,
    )
    const { onsetMs: startMs, peakMs, endMs, sampleMotion } = sampler.timeline
    const view: FlightBranch = { ...info, startMs, peakMs, endMs, sampleMotion }
    return { branch, k, view, ...sampler }
  })
  const system: FlightSystem = { settings, events, budget, branches: tracks.map((t) => t.view) }
  const endMs = tracks.reduce((t, b) => Math.max(t, b.view.endMs), onsetMs)
  type Track = (typeof tracks)[number]

  // Component power is weighted. A grain's diameter, speed and temperature
  // remain properties of the representative body, never its entire group.
  function detail(track: Track, p: Knot): FlightSample {
    const {
      k,
      branch: { multiplicity: n, densityKgM3 },
    } = track
    const at = (field: number) => lerp(k[p.a + field]!, k[p.b + field]!, p.f)
    const massKg = at(field.massKg)
    const motion = track.motion(p)
    const altitudeM = Math.max(0, Math.min(120000, ecefToGeodetic(motion.position).elevationM))
    return {
      ...motion,
      heightKm: altitudeM / 1000,
      densityKgM3: standard1976.densityAt(altitudeM),
      speedKmS: p.speedMS / 1000,
      lagM: Math.max(0, 1000 * track.speed0 * p.t - p.distanceM),
      opticalW: p.opticalW,
      massMg: n * massKg * 1e6,
      vaporizedMg: n * Math.max(0, k[field.massKg]! - massKg) * 1e6,
      temperatureK: at(field.temperatureK),
      coreTemperatureK: null,
      massLossMgS: n * at(field.massLossKgS) * 1e6,
      decelerationKmS2: at(field.decelerationMS2) / 1000,
      dissipationKW: (n * at(field.dissipationW)) / 1000,
      diameterMm: equivalentDiameterM(massKg, densityKgM3) * 1000,
      efficiency: photometry.id === 'camo' ? null : photometry.efficiency,
      extrapolated: false,
    }
  }

  // Use the farthest luminous point along the original ray as the reference
  // for geometry. Sum at the same time, not at each branch's individual peak.
  // In an intentionally dark trial, the leading solid remains inspectable.
  function combined(utcMs: number, full: false): MotionSample | null
  function combined(utcMs: number, full: true): FlightSample | null
  function combined(utcMs: number, full: boolean): MotionSample | FlightSample | null {
    if (!(utcMs >= onsetMs && utcMs <= endMs)) return null
    let leader: Track | undefined, head: Knot | undefined
    let intensity = 0,
      solidKg = 0,
      emittedW = 0,
      loss = 0,
      mechanical = 0,
      rear = Infinity
    const components = full ? ([] as MotionSample[]) : null
    for (const tr of tracks) {
      const state = tr.locate(utcMs)
      const { k, branch: b } = tr
      if (!state) {
        // A speed cutoff or exit retains solid matter. A transfer does
        // not, since its remaining mass is accounted for by the daughters.
        if (full && utcMs > tr.view.endMs && !transfers(b.termination))
          solidKg += b.multiplicity * k[k.length - STRIDE + field.massKg]!
        continue
      }
      const luminous = state.opticalW > 0
      const leadingLit = head !== undefined && head.opticalW > 0
      if (
        !head ||
        (luminous && !leadingLit) ||
        (luminous === leadingLit && state.distanceM > head.distanceM)
      ) {
        leader = tr
        head = state
      }
      intensity += state.opticalW / photometry.zeroMagnitudeW
      if (components) {
        components.push(tr.motion(state))
        rear = Math.min(rear, state.distanceM)
        const at = (column: number) =>
          b.multiplicity * lerp(k[state.a + column]!, k[state.b + column]!, state.f)
        solidKg += at(field.massKg)
        emittedW += state.opticalW
        mechanical += at(field.dissipationW)
        loss += at(field.massLossKgS)
      }
    }
    if (!head || !leader) return null
    if (!components) return { ...leader.motion(head), intensity }
    const sample = detail(leader, head)
    const single = components.length === 1 && leader.branch.multiplicity === 1
    return {
      ...sample,
      intensity,
      components,
      opticalW: emittedW,
      massMg: solidKg * 1e6,
      vaporizedMg: Math.max(0, budget.initialKg - solidKg) * 1e6,
      separationM: Math.max(0, head.distanceM - rear),
      temperatureK: single ? sample.temperatureK : null,
      diameterMm: single ? sample.diameterMm : null,
      massLossMgS: loss * 1e6,
      dissipationKW: mechanical / 1000,
    }
  }
  const timeline = {
    onsetMs,
    peakMs,
    endMs,
    peakIntensity,
    peakMagnitude: peak?.absoluteMag ?? Infinity,
    sampleMotion: (utcMs: number) => combined(utcMs, false),
  }

  function component(id: string): FlightSolution | null {
    if (!('stride' in trace)) return null
    const track = tracks.find((t) => t.branch.id === id)
    if (!track) return null
    const { branch } = track
    return {
      ...track.timeline,
      branchId: id,
      ablation: ablationHistory(track.k, STRIDE, track.locate, branch.multiplicity),
      entry,
      photometry,
      model: trace.model,
      termination: branch.termination,
      light: branch.light,
      experiment: trace.experiment,
      densityKgM3: branch.densityKgM3,
      extrapolated: false,
      maxTemperatureMs: branch.maxTemperatureMs,
      maxDissipationMs: branch.maxDissipationMs,
      maxDecelerationMs: branch.maxDecelerationMs,
      maxMassLossMs: branch.maxMassLossMs,
      evaporationMs: branch.evaporationMs,
      sample(utcMs) {
        const p = track.locate(utcMs)
        if (!p) return null
        let separationM = 0
        for (const other of tracks) {
          if (other === track) continue
          const position = other.locate(utcMs)
          if (position) separationM = Math.max(separationM, position.distanceM - p.distanceM)
        }
        return { ...detail(track, p), separationM }
      },
    }
  }
  return { timeline, system, component, sample: (utcMs: number) => combined(utcMs, true) }
}

export function rehydrateMotion(trace: MotionTrace, layout: FragmentLayout): MotionSolution {
  const { timeline, system } = rehydrate(trace, layout)
  const { model, entry, termination, photometry, light, terminalMassKg } = trace
  return { ...timeline, model, entry, termination, photometry, light, terminalMassKg, system }
}

export function rehydrateDiagnostics(trace: Trace, layout: FragmentLayout): FlightSolution {
  const { timeline, system, component, sample } = rehydrate(trace, layout)
  const { knots: _, stride: _stride, layout: _layout, ...meta } = trace
  return { ...meta, ...timeline, system: { ...system, component }, sample }
}

export function componentSolution(solution: FlightSolution, id: string): FlightSolution | null {
  return solution.system?.component?.(id) ?? null
}
