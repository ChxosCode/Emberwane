import type { Horizontal } from '../../astronomy/frames'
import type { FlightObserver } from '../flights/observer'
import type { FlashSettings } from '../illumination'
import { previousUtc, type FlightSolution } from '../solutions'
import type { Environment } from '../visibility/environment'
import { recoveryModel, type Memory } from './recovery'
import { luminance } from '../visibility/environment'
import { baselineLimit, contrastLossMag, createStimulus, dark, type Stimulus } from './stimulus'
import type { PerceptionHistory, PerceptionSettings, PerceptionState } from './types'

/** Both sides of instantaneous transfers must be explicit. The parent
 * retires exclusively and a non-transferring branch owns its last instant. */
function landmarks(flight: FlightSolution) {
  const start = flight.entry.utcMs,
    end = flight.endMs
  const times = new Set([start, end, flight.peakMs, flight.onsetMs])
  for (const track of flight.system?.branches ?? []) {
    times.add(previousUtc(track.startMs))
    times.add(track.startMs)
    times.add(track.peakMs)
    times.add(previousUtc(track.endMs))
    times.add(track.endMs)
    times.add(-previousUtc(-track.endMs))
  }
  return [...times].filter((t) => t >= start && t <= end).sort((a, b) => a - b)
}

const incident = (v: Stimulus) => v.directLux + v.scatteredLux

/** Compile once in simulation time. Prefix doses and the response at each
 * knot allow a seek to resolve at most one additional integration interval. */
export function compilePerception(...args: Parameters<typeof perceptionSteps>): PerceptionHistory {
  const task = perceptionSteps(...args)
  let result = task.next()
  while (!result.done) result = task.next()
  return result.value
}

/** Yield at completed integration intervals and peak refinement probes.
 * The observer chooses when to resume. Timing never changes the quadrature. */
export function* perceptionSteps(
  solution: FlightSolution,
  observer: FlightObserver,
  env: Environment,
  flash: FlashSettings,
  settings: PerceptionSettings,
  blocked?: (d: Horizontal) => boolean,
  companions: readonly FlightSolution[] = [],
): Generator<void, PerceptionHistory> {
  const flights = [solution, ...companions]
  if (flights.some((f) => f.branchId || (f.model !== 'thermal' && f.model !== 'experiment')))
    throw new RangeError('Perception requires a whole Thermal flight or thermal experiment')
  if (!(settings.gaze.altitudeDeg >= 0 && settings.gaze.altitudeDeg <= 90))
    throw new RangeError('Expected a gaze above the horizon')
  const stimulus = createStimulus(
    solution,
    observer,
    env,
    { ...flash },
    { ...settings, gaze: { ...settings.gaze } },
    blocked,
    companions,
  )
  const { ambientLux } = stimulus
  const { initial, advance, recoveredMs } = recoveryModel(settings, ambientLux)
  const points = [...new Set(flights.flatMap(landmarks))].sort((a, b) => a - b)
  const startMs = points[0]!,
    endMs = points.at(-1)!
  const times: number[] = []
  const light: Stimulus[] = []
  const memory: Memory[] = []
  const step = Math.max(8, (endMs - startMs) / 2048)
  function append(time: number, v: Stimulus) {
    const last = times.length - 1
    if (last >= 0 && time <= times[last]!) return
    times.push(time)
    light.push(v)
    memory.push(last < 0 ? initial : integrate(last, time))
  }
  function integrate(i: number, utcMs: number) {
    const dtMs = utcMs - times[i]!
    const f = (0.5 * dtMs) / (times[i + 1]! - times[i]!)
    const a = light[i]!,
      b = light[i + 1]!
    // The integral of the linear stimulus to a partial step equals its
    // midpoint value times the elapsed duration. Never divide by the
    // requested frame rate or consult a previous query.
    return advance(
      memory[i]!,
      dtMs / 1000,
      a.directLux + (b.directLux - a.directLux) * f,
      a.scatteredLux + (b.scatteredLux - a.scatteredLux) * f,
    )
  }
  function* interval(end: number, b: Stimulus, depth: number): Generator<void> {
    const start = times.at(-1)!
    const mid = start + (end - start) / 2
    if (mid > start && mid < end) {
      const m = stimulus.at(mid)
      const a = light.at(-1)!
      const peak = Math.max(incident(a), incident(m), incident(b))
      const bend = Math.abs(incident(a) - 2 * incident(m) + incident(b))
      if (depth < 7 && bend > 0.005 * Math.max(peak, 1e-12)) {
        yield* interval(mid, m, depth + 1)
        yield* interval(end, b, depth + 1)
        return
      }
      append(mid, m)
    }
    append(end, b)
    yield
  }
  append(startMs, stimulus.at(startMs))
  for (let i = 1; i < points.length; i++) {
    const lo = points[i - 1]!,
      hi = points[i]!
    const count = Math.ceil((hi - lo) / step)
    for (let j = 1; j <= count; j++) {
      const t = j === count ? hi : lo + ((hi - lo) * j) / count
      yield* interval(t, stimulus.at(t), 0)
    }
  }
  const last = times.length - 1
  function sample(utcMs: number): PerceptionState {
    if (!Number.isFinite(utcMs)) throw new RangeError('Invalid observer time')
    let state: Memory, v: Stimulus
    if (utcMs < startMs) {
      state = initial
      v = dark
    } else if (utcMs > endMs) {
      state = advance(memory[last]!, (utcMs - endMs) / 1000)
      v = dark
    } else {
      let i = 0,
        j = times.length
      while (i + 1 < j) {
        const mid = (i + j) >>> 1
        if (times[mid]! <= utcMs) i = mid
        else j = mid
      }
      const exact = times[i] === utcMs
      state = exact ? memory[i]! : integrate(i, utcMs)
      // Keep the physical values, including terrain and angular glare,
      // at the requested fractional instant even between integration knots.
      v = exact ? light[i]! : stimulus.at(utcMs)
    }
    const deficitMag = state.fastMag + state.slowMag
    // Keep adaptation anchored to pre-flash illuminance. A moving cloud
    // can hide the target after sensitivity has already returned.
    const sky = env.clouds ? env.sample(settings.gaze, utcMs) : null
    const backgroundCdM2 = sky ? luminance(sky.skyMag) : stimulus.backgroundCdM2
    const baselineLimitMag = sky
      ? baselineLimit(settings.gaze, env, sky, utcMs)
      : stimulus.baselineLimitMag
    const contrastLimitMag =
      baselineLimitMag - contrastLossMag(backgroundCdM2, v.scatterCdM2 + v.glareCdM2)
    return {
      utcMs,
      ...v,
      ...state,
      ambientLux,
      baselineLimitMag,
      contrastLimitMag,
      deficitMag,
      effectiveLimitMag: contrastLimitMag - deficitMag,
      exposureLuxS: state.accumulatedDirectLuxS + state.accumulatedSkyLuxS,
    }
  }

  // Keep exact boundary candidates even if the maximum is discontinuous.
  function* peak(key: (i: number) => number, valueAt: (utcMs: number) => number) {
    let index = 0
    for (let i = 1; i < times.length; i++) if (key(i) > key(index)) index = i
    let time = times[index]!,
      value = key(index)
    if (!value) return { time, value }
    let lo = times[index - 1] ?? time,
      hi = times[index + 1] ?? time
    for (let i = 0; i < 28 && hi - lo > 0.001; i++) {
      const x = lo + (hi - lo) / 3,
        y = hi - (hi - lo) / 3
      const a = valueAt(x),
        b = valueAt(y)
      if (a > value) {
        value = a
        time = x
      }
      if (b > value) {
        value = b
        time = y
      }
      if (a > b) hi = y
      else lo = x
      yield
    }
    return { time, value }
  }
  const exposure = yield* peak(
    (i) => incident(light[i]!),
    (t) => incident(stimulus.at(t)),
  )
  const deficit = yield* peak(
    (i) => memory[i]!.fastMag + memory[i]!.slowMag,
    (t) => sample(t).deficitMag,
  )
  return {
    startMs,
    endMs,
    times: Object.freeze(times),
    peakExposureMs: exposure.value ? exposure.time : solution.peakMs,
    peakDeficitMs: deficit.time,
    peakDeficitMag: deficit.value,
    recoveredMs: recoveredMs(memory[last]!, endMs, deficit.value),
    sample,
  }
}
