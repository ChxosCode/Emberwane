import type { CompositionModel } from './index'
import type { LineSignals, MaterialEmission } from '../emission/composition'
import { componentSolution, previousUtc, type FlightSolution } from '../solutions'

export interface TimingMark {
  readonly utcMs: number
  /** No single emitting height when separate groups overlap. */
  readonly heightKm: number | null
}

type Metal = 'sodium' | 'magnesium' | 'iron'
type HalfTimes = Readonly<Record<Metal, TimingMark | null>>
export interface CompositionTiming {
  readonly release: HalfTimes
  readonly light: HalfTimes
  /** Intrinsic, relative group signals integrated over seconds. */
  readonly integrated: LineSignals
}

/** Keep every discontinuity, including the start and end of a grain
 * whose whole flight fits between two ordinary quadrature samples. */
function integrateLines(
  subject: FlightSolution,
  light: MaterialEmission,
  branchId: string | undefined,
  stepMs: number,
) {
  const { onsetMs, endMs, peakMs } = subject
  const edges = new Set([onsetMs, peakMs, endMs])
  for (const track of subject.system?.branches ?? []) {
    edges.add(track.startMs)
    edges.add(track.peakMs)
    edges.add(track.endMs)
  }
  // Bound work on long grazing trajectories. Each edge costs at most
  // one extra slice, independent of how many other branches overlap it.
  const step = Math.max(stepMs, (endMs - onsetMs) / 16384)
  const times = [...edges].sort((a, b) => a - b)
  const sums = [{ utcMs: onsetMs, sodium: 0, magnesium: 0, iron: 0 }]
  let prior = sums[0]!
  for (let i = 1; i < times.length; i++) {
    const start = times[i - 1]!,
      end = times[i]!
    const count = Math.ceil((end - start) / step)
    for (let j = 1; j <= count; j++) {
      const utcMs = j === count ? end : start + ((end - start) * j) / count
      const dt = (utcMs - prior.utcMs) / 1000
      const mid = (utcMs + prior.utcMs) / 2
      const signal = light.signals(mid === utcMs ? previousUtc(utcMs) : mid, branchId)
      prior = {
        utcMs,
        sodium: prior.sodium + dt * signal.sodium,
        magnesium: prior.magnesium + dt * signal.magnesium,
        iron: prior.iron + dt * signal.iron,
      }
      sums.push(prior)
    }
  }
  return sums
}

/** Times to half of each metal's actual vaporized mass and half of its
 * integrated line light. Retained or transferred solids never count as gas.
 * Supply the full solution even for a selected component. Cache per edit. */
export function compositionTiming(
  solution: FlightSolution,
  composition: CompositionModel,
  light: MaterialEmission,
  branchId?: string,
  stepMs = 0.5,
): CompositionTiming {
  if (!Number.isFinite(stepMs) || stepMs <= 0) throw new RangeError('Invalid line integration step')
  const branch = branchId ? composition.branches.find((b) => b.id === branchId) : null
  const track = branch && solution.system ? componentSolution(solution, branch.id) : solution
  if (
    !track ||
    (branchId && !branch) ||
    composition.solution.sampleMotion !== solution.sampleMotion ||
    light.composition !== composition
  )
    throw new RangeError('Expected the composition of the selected flight and track')
  const subject = track

  function mark(at: number): TimingMark {
    const utcMs =
      branch &&
      (branch.termination === 'split' || branch.termination === 'release') &&
      at === branch.endMs
        ? previousUtc(at)
        : at
    const sample = subject.sample(utcMs)
    const heightKm = sample && (sample.components?.length ?? 1) === 1 ? sample.heightKm : null
    return { utcMs, heightKm }
  }
  function halfRelease(element: Metal) {
    const target = (branch ?? composition.budget).vaporizedMg[element] / 2
    if (!(target > 0)) return null
    let lo = subject.onsetMs,
      hi = subject.endMs
    for (let n = 0; n < 52; n++) {
      const t = (lo + hi) / 2
      if (t === lo || t === hi) break
      const value = composition.sample(t, branchId)
      if (!value) return null
      if (value.releasedMg[element] < target) lo = t
      else hi = t
    }
    return mark(hi)
  }

  const curve = integrateLines(subject, light, branchId, stepMs)
  const { sodium, magnesium, iron } = curve[curve.length - 1]!
  const integrated = { sodium, magnesium, iron }
  function halfLight(element: Metal) {
    const target = integrated[element] / 2
    if (!(target > 0)) return null
    const i = curve.findIndex((row) => row[element] >= target)
    const a = curve[i - 1]!,
      b = curve[i]!
    const f = (target - a[element]) / (b[element] - a[element])
    return mark(a.utcMs + f * (b.utcMs - a.utcMs))
  }
  const halfTimes = (half: (element: Metal) => TimingMark | null) => ({
    sodium: half('sodium'),
    magnesium: half('magnesium'),
    iron: half('iron'),
  })
  return { release: halfTimes(halfRelease), light: halfTimes(halfLight), integrated }
}
