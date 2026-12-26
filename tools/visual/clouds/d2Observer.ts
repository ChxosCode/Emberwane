// Off-screen scientific reads. The camera, display gain and GPU quality
// never participate. One request owns one immutable weather/terrain snapshot.
import { observeAt } from '../../../src/astronomy/observation'
import { horizontalToEnu } from '../../../src/astronomy/frames'
import { obstructionFor, type Terrain } from '../../../src/landscapes/obstruction'
import { examples } from '../../../src/observer/examples'
import { cloudDirection } from '../../../src/simulation/clouds/direct'
import { cloudEnvironment } from '../../../src/simulation/clouds/environment'
import type { Weather } from '../../../src/simulation/clouds/weather'
import { flightObserver } from '../../../src/simulation/flights/observer'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { defaultFlash } from '../../../src/simulation/illumination'
import { flashForAir } from '../../../src/simulation/optics/profile'
import {
  compilePerception,
  defaultPerception,
  starDirection,
  baselineLimit,
  contrastLossMag,
  type Star,
} from '../../../src/simulation/perception'
import {
  environment,
  luminance,
  type ObservingConditions,
} from '../../../src/simulation/visibility/environment'
import { assessSolution, environmentAtPeak } from '../../../src/simulation/visibility/sightings'
import { observerDraw } from '../../../src/simulation/visibility/perception'
import { generatedFlight, twinEvents } from './d2Flash'
import { moonlitKey } from './measurements'
import type { Treatment } from './interaction'

export const targetHip = 98583
export interface ObserverInputs {
  sceneId: string
  conditions: ObservingConditions
  field: Weather | null
  treatment: Treatment
  terrain: Terrain | null
  star?: Star
}

function skyAt(base: ReturnType<typeof environment>, input: ObserverInputs, utcMs: number) {
  return cloudEnvironment(
    base,
    input.treatment === 'clear' ? null : input.field,
    utcMs,
    input.treatment === 'integrated' ? 'integrated' : 'direct',
  )
}

function geminid() {
  const { observation, seed, shower, target } = examples.moonlit
  const flight = createFlightQuery(
    observation.site,
    seed,
    shower,
  )(moonlitKey - 1000, moonlitKey + 1000).find((f) => f.entry.id === target.id)
  if (!flight) throw Error('Missing reference meteor')
  return flight
}

export function assessMeteor(input: ObserverInputs) {
  const { conditions } = input
  const site = examples.watch.observation.site
  const observer = flightObserver(site)
  const flight = input.sceneId === 'CL52' ? generatedFlight() : geminid()
  const clear = environmentAtPeak(flight, site, conditions)
  const env = skyAt(clear, input, flight.peakMs)
  const blocked = input.terrain ? obstructionFor(input.terrain) : undefined
  const result = assessSolution(flight, observer, env, blocked)
  const baseline = env === clear ? result : assessSolution(flight, observer, clear, blocked)
  return {
    kind: 'sighting' as const,
    ...result,
    emissionMs: flight.peakMs,
    id: flight.entry.id,
    clearProbability: baseline.referenceProbability,
    clearMag: baseline.receivedMag,
    draw: observerDraw(flight.entry, conditions.observerSeed),
    azimuth: conditions.azimuthDeg,
  }
}

// Match the reference star at the flash. The observers keep that gaze;
// project the actual catalog star again at each requested UTC.
export function recoveryStudy(input: ObserverInputs) {
  if (!input.star || input.star.hip !== targetHip) throw Error('Missing target star')
  const star = input.star
  const site = examples.watch.observation.site
  const observer = flightObserver(site)
  const flights = twinEvents().map((event) => event.solution)
  const first = flights[0]!
  const start = Math.min(...flights.map((f) => f.entry.utcMs))
  const blocked = input.terrain ? obstructionFor(input.terrain) : undefined
  const at = (utc: number) => {
    const base = environment(observeAt({ site, epochUtcMs: utc }, 0), input.conditions)
    return skyAt(base, input, utc)
  }
  const before = at(start)
  const peak = first.peakMs
  const gaze = starDirection(star, at(peak))
  const settings = { ...defaultPerception, gaze }
  const compile = (factor: number) =>
    compilePerception(
      first,
      observer,
      before,
      flashForAir(defaultFlash, before.air),
      { ...settings, fastS: settings.fastS * factor, slowS: settings.slowS * factor },
      blocked,
      flights.slice(1),
    )
  const histories = [compile(1), compile(2)]
  return (utc: number) => {
    const env = at(utc)
    const dir = starDirection(star, env)
    const hidden = dir.altitudeDeg <= 0 || !!blocked?.(dir)
    const sky = env.sample(dir, utc)
    const weatherLimit = baselineLimit(dir, env, sky, utc)
    const pass = hidden
      ? null
      : (env.clouds?.optics.ray(cloudDirection(horizontalToEnu(dir)), utc) ?? 1)
    const states = histories.map((h) => h.sample(utc))
    const stimulus = states[0]!
    // Veiling and scatter follow the fixed gaze. The additional deficit
    // reflects the integrated exposure and can outlast the flash.
    const glareLoss = contrastLossMag(
      luminance(sky.skyMag),
      stimulus.glareCdM2 + stimulus.scatterCdM2,
    )
    const withoutFlash = weatherLimit - star.magnitude
    const immediate = withoutFlash - glareLoss
    const observers = histories.map((h, i) => {
      const loss = states[i]!.deficitMag
      const margin = immediate - loss
      const status = hidden
        ? 'Terrain'
        : margin >= 0
          ? 'Visible'
          : withoutFlash < 0
            ? 'Below baseline'
            : immediate < 0
              ? 'Flash contrast'
              : 'Recovering'
      return {
        loss,
        margin: hidden ? null : margin,
        status,
        recovered: h.recoveredMs,
        peakLoss: h.peakDeficitMag,
      }
    })
    return {
      kind: 'recovery' as const,
      utc,
      peak,
      peakExposureMs: histories[0]!.peakExposureMs,
      pass,
      observers,
      weatherMargin: hidden ? null : withoutFlash,
      glareLoss,
      starMag: star.magnitude,
      background: sky.skyMag,
      directLux: stimulus.directLux,
      diffuseLux: stimulus.scatteredLux,
      ambientLux: stimulus.ambientLux,
      exposureLuxS: stimulus.exposureLuxS,
      direction: dir,
    }
  }
}

export type ObserverResult =
  ReturnType<typeof assessMeteor> | ReturnType<ReturnType<typeof recoveryStudy>>
export type ObserverRequest = { utc: number; setup?: ObserverInputs }
