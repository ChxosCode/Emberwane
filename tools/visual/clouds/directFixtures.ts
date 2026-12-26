// Two views of the same solved Thermal erosion event from the Chicago
// examples. The normal sky and archived studies never request this solver.
import { examples, erosionExampleOffsetMs } from '../../../src/observer/examples'
import type { FlightFrame } from '../../../src/renderer/flights'
import { defaultAppearance, exposurePresets } from '../../../src/simulation/appearance'
import { createArrivals, entryRegion } from '../../../src/simulation/arrivals'
import { editRegion, placeRegion, type Weather } from '../../../src/simulation/clouds/weather'
import { compileComposition, compositionProfiles } from '../../../src/simulation/composition'
import { flightObserver, visibleSources } from '../../../src/simulation/flights/observer'
import type { DirectBeam } from '../../../src/simulation/flights/transmission'
import { breakupDefaults } from '../../../src/simulation/fragmentation'
import { numericalSolution, solveTrace } from '../../../src/simulation/solutions'
import {
  compileTrain,
  defaultTrain,
  sampleTrain,
  type TrainSample,
} from '../../../src/simulation/trains'
import type { Horizontal } from '../../../src/astronomy/frames'
import { createCloudOptics } from '../../../src/simulation/clouds/direct'
import { rayAt } from './measurements'

const {
  target,
  seed,
  observation: { site },
} = examples.erosion
const startUtcMs = examples.watch.observation.epochUtcMs
const observer = flightObserver(site)
const head = { ...defaultAppearance, exposure: exposurePresets.speed }

function solve() {
  const entry = createArrivals(seed)
    .between(target.utcMs, target.utcMs + 1, entryRegion(site, 150))
    .find((e) => e.id === target.id)
  if (!entry) throw Error('Missing erosion example')
  return numericalSolution(
    solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('erosion') }),
  )
}
let solution: ReturnType<typeof solve> | undefined
let record: ReturnType<typeof compileTrain> | undefined

function opening(w: Weather, at: number, azimuthDeg: number, altitudeDeg: number, radius: number) {
  const gap = placeRegion(w, 'high', 'clearing', rayAt({ azimuthDeg, altitudeDeg }), at)
  return editRegion(gap, w.nextId, { radius, softness: 0.07 }, at)
}
function veil(w: Weather): Weather {
  return {
    ...w,
    high: { ...w.high, coverage: 100, base: 12, thickness: 0.4, depth: 6, heading: 180, speed: 12 },
  }
}
export const directScenes = [
  {
    name: 'Fragments at a cloud edge',
    startUtcMs,
    peakMs: target.utcMs - startUtcMs + erosionExampleOffsetMs,
    view: { azimuth: 349.123, altitude: 45.46, fov: 3 },
    landscape: 'open-prairie',
    seed: 723,
    preset: 'veil',
    pattern: 'veil',
    detail:
      'Thermal erosion · 1 ms shutter. Watch the grain groups at the rim of the upper opening at +7.551 s. The remnant crosses a second gap farther down.',
    arrange(w: Weather, at: number) {
      const upper = opening(veil(w), at, 349.12, 45.68, 0.1)
      return opening(upper, at, 349.19, 44.86, 0.1)
    },
  },
  {
    name: 'Drifting train',
    startUtcMs,
    peakMs: target.utcMs - startUtcMs + 61400,
    view: { azimuth: 349.43, altitude: 46.8, fov: 9 },
    landscape: 'open-prairie',
    seed: 723,
    preset: 'veil',
    pattern: 'veil',
    detail:
      'One minute after the erosion flight. A clearing crosses the same wind-sheared train. Enhanced 40× is for display only. Compare at 1× or 10×.',
    arrange(w: Weather, at: number) {
      return opening(veil(w), at, 349.43, 46.8, 0.3)
    },
  },
] as const

export function directFixture(
  id: string,
  utcMs: number,
  beam?: DirectBeam,
  extinction = 0.2,
  blocked?: (dir: Horizontal) => boolean,
): { frame: FlightFrame | undefined; train: TrainSample | null } | null {
  if (id !== 'CL37' && id !== 'CL38') return null
  const flight = (solution ??= solve())
  const showTrain = id === 'CL38'
  const frame: FlightFrame = {
    observer,
    utcMs,
    flights: [],
    selected: flight,
    directBeam: beam,
    blocked,
    enhanced: showTrain,
    appearance: head,
  }
  if (!showTrain || utcMs <= flight.onsetMs) return { frame, train: null }
  record ??= compileTrain(compileComposition(flight, compositionProfiles.ci))
  return {
    frame,
    train: sampleTrain(record, utcMs, defaultTrain, observer, extinction, blocked, beam),
  }
}

// Instantaneous, flux-weighted transmission. Keep this separate from the
// camera shutter and from the 40× train presentation.
export function fixtureReading(
  id: string,
  utc: number,
  weather: Weather,
  extinction: number,
  blocked?: (d: Horizontal) => boolean,
) {
  if (id !== 'CL37' && id !== 'CL38') return null
  const beam = createCloudOptics(weather).beam
  const clear = directFixture(id, utc, undefined, extinction, blocked)!
  if (id === 'CL38') {
    const cloudy = directFixture(id, utc, beam, extinction, blocked)!.train
    const total = clear.train?.flux ?? 0
    return {
      kind: 'train',
      count: clear.train?.segments.length ?? 0,
      fraction: total ? (cloudy?.flux ?? 0) / total : null,
    }
  }
  const system = clear.frame?.selected?.system
  const groups = system ? visibleSources(observer, system, utc, extinction, blocked) : []
  const values = groups.map((s) => beam(s.enu, utc))
  const flux = groups.reduce((n, s) => n + s.flux, 0)
  const received = groups.reduce((n, s, i) => n + values[i]! * s.flux, 0)
  return {
    kind: 'fragments',
    count: groups.length,
    fraction: flux ? received / flux : null,
    range: values.length ? ([Math.min(...values), Math.max(...values)] as const) : null,
  }
}
