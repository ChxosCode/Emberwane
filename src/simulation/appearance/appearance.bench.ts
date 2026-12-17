import assert from 'node:assert/strict'
import { ecefToGeodetic } from '../../astronomy/earth'
import { DEG } from '../../astronomy/frames'
import { magnitude } from '../../astronomy/vector'
import { createArrivals, entryRegion } from '../arrivals'
import { compileComposition, compositionProfiles } from '../composition'
import { redden } from '../emission'
import { compileMaterialEmission, type MaterialEmission } from '../emission/composition'
import { integrateFlight, LIGHT_HISTORY_MS } from '../flights/exposure'
import { flightObserver, type FlightObserver } from '../flights/observer'
import { breakupDefaults, type FragmentSettings } from '../fragmentation'
import { entryPath, scale } from '../physics/path'
import { empiricalSolution, numericalSolution, solveTrace, type FlightSolution } from '../solutions'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { defaultAppearance, exposurePresets, type ExposureSettings } from './index'
import { appearanceReading } from './diagnostics'
import { opticalProfile, sweptKernel } from './optics'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chicago = flightObserver(site)
const epoch = Date.UTC(2026, 11, 14, 8)
const start = epoch + 86533
const gen = createArrivals(837294)
const local = entryRegion(site, 150)
const entry = gen.between(start, start + 1, local)[0]!
const extinction = 0.2
const { ci } = compositionProfiles
const { instant, speed, video, observation } = exposurePresets
const custom = { ...observation, shutterMs: 7.25, taper: false, wake: 0.35, decayMs: 90 }

interface Scene {
  name: string
  flight: FlightSolution
  observer: FlightObserver
  at: number
}
function scenario(name: string, flight: FlightSolution, observer = chicago, at = flight.peakMs) {
  return { name, flight, observer, at }
}
function solve(breakup?: FragmentSettings) {
  return numericalSolution(solveTrace(entry, 'thermal', undefined, breakup ? { breakup } : {}))
}
const intact = solve()
const split = solve({ ...breakupDefaults('split'), trigger: 'time', threshold: 1.15 })
const erosion = solve(breakupDefaults('erosion'))
const dust = solve(breakupDefaults('dust'))
const path = entryPath(entry)
const foot = ecefToGeodetic(scale(path.positionAt(path.endDistanceM), 0.001))
const cases = [
  scenario('Faint empirical', empiricalSolution(gen.between(epoch, epoch + 10000, local)[0]!)!),
  scenario('Intact', intact),
  scenario('Timed split', split),
  scenario('Sudden dust', dust),
  scenario('Erosion', erosion),
  scenario('Erosion +1.018 s', erosion, chicago, start + 1018),
  scenario('Combined', solve(breakupDefaults('combined'))),
  scenario('Downstream', intact, flightObserver({ ...foot, elevationM: 0 })),
  scenario('Low', intact, flightObserver({ ...site, latitudeDeg: 39 })),
]

// An independent 5 µs midpoint sum. Use the same physical histories but
// neither the exposure integrator nor its subdivision and weighting code.
// Distinct grids for the two kernels avoid sampling across the shutter edge.
function reference(
  { flight, observer }: Scene,
  at: number,
  e: ExposureSettings,
  light?: MaterialEmission,
) {
  const stepMs = 0.005
  let head = 0,
    wake = 0,
    red = 0,
    green = 0,
    blue = 0
  for (const track of flight.system?.branches ?? [flight]) {
    const oldest = at - ('startMs' in track ? track.startMs : track.onsetMs)
    const youngest = Math.max(0, at - track.endMs)
    function flux(age: number, weight: number) {
      const state = track.sampleMotion(at - age)
      if (!state?.intensity) return 0
      const { enu, occluded } = observer.direction(state.position)
      if (occluded) return 0
      const distance = magnitude(enu)
      const alt = Math.asin(Math.min(1, Math.max(-1, enu.z / distance))) / DEG
      const loss = extinctionMag(alt, extinction)
      const signal = state.intensity * (100 / distance) ** 2 * transmission(loss) * weight
      if (light) {
        const color = redden(light.colorAt(at - age, 'id' in track ? track.id : undefined), loss)
        red += signal * color[0]
        green += signal * color[1]
        blue += signal * color[2]
      }
      return signal
    }
    function integrate(duration: number, weight: (age: number) => number) {
      const span = Math.min(duration, oldest) - youngest
      if (span <= 0) return 0
      const count = Math.ceil(span / stepMs)
      const dt = span / count
      let sum = 0
      for (let i = 0; i < count; i++) {
        const age = youngest + (i + 0.5) * dt
        sum += flux(age, weight(age) * dt)
      }
      return sum
    }
    if (e.shutterMs === 0) {
      head += flux(0, 1)
      continue
    }
    head += integrate(
      e.shutterMs,
      (age) => ((1 - e.wake) * (e.taper ? 2 * (1 - age / e.shutterMs) : 1)) / e.shutterMs,
    )
    if (e.wake > 0)
      wake += integrate(
        LIGHT_HISTORY_MS,
        (age) =>
          (e.wake * Math.exp(-age / e.decayMs)) /
          (e.decayMs * (1 - Math.exp(-LIGHT_HISTORY_MS / e.decayMs))),
      )
  }
  return { head, wake, flux: head + wake, red, green, blue }
}
function frame(
  { observer, flight }: Scene,
  at: number,
  exposure?: ExposureSettings,
  light?: MaterialEmission,
) {
  let head = 0,
    wake = 0,
    red = 0,
    green = 0,
    blue = 0,
    count = 0
  integrateFlight(
    flight,
    observer,
    at,
    (_, h, w, _s, color) => {
      head += h
      wake += w
      if (color) {
        red += (h + w) * color[0]
        green += (h + w) * color[1]
        blue += (h + w) * color[2]
      }
      count++
    },
    extinction,
    light,
    exposure,
    flight,
  )
  return { head, wake, flux: head + wake, red, green, blue, count }
}

function convergence(scene: Scene) {
  const { flight, at, name } = scene
  const peak = reference(scene, flight.peakMs, instant).flux
  const first = flight.system?.events[0]
  const visits = new Set([
    at,
    at - 2,
    at + 0.25,
    at + 16,
    at + 39.125,
    flight.onsetMs + 0.25,
    flight.endMs + 1,
    flight.endMs + LIGHT_HISTORY_MS,
  ])
  if (first)
    for (const offset of [0, 0.25, 1, 3, 7.25])
      visits.add(flight.entry.utcMs + first.elapsedS * 1000 + offset)
  let bright = 0,
    faint = 0,
    count = 0
  for (const exp of [observation, instant, speed, video, custom]) {
    for (const utc of visits) {
      const actual = frame(scene, utc, exp)
      const target = reference(scene, utc, exp)
      // Prevent opposite errors in the two terms from cancelling.
      const delta = Math.abs(actual.head - target.head) + Math.abs(actual.wake - target.wake)
      if (target.flux >= 0.01 * peak) bright = Math.max(bright, delta / target.flux)
      else faint = Math.max(faint, delta / peak)
      count++
    }
  }
  const exact = reference(scene, at, observation).flux
  const legacy = frame(scene, at).flux
  const refined = frame(scene, at, observation).flux
  return {
    name,
    count,
    'legacy flux': legacy.toFixed(7),
    'adaptive flux': refined.toFixed(7),
    '5 µs flux': exact.toFixed(7),
    'focus error %': (100 * (refined / exact - 1)).toFixed(5),
    'max bright %': (100 * bright).toFixed(5),
    'max faint / peak %': (100 * faint).toFixed(6),
    pass: bright < 0.01 && faint < 0.0001,
  }
}
console.log('Fixed trajectories · seed 837294 · UTC 2026-12-14 · k = 0.2 mag/air mass')
const results = cases.map(convergence)
console.table(results)
assert(
  results.every((r) => r.pass),
  'Exceeded the 1% bright or 0.01% of peak faint error budget',
)

console.log('Central 90% of light along the projected track, in arcminutes before optical blur')
console.table(
  cases.map(({ name, observer, flight, at }) => {
    const reading = observer.measureSolution(flight, at)!
    const extent = (s: ExposureSettings) => {
      const result = appearanceReading(flight, observer, at, extinction, s)
      assert(result.exposureDeg !== null)
      return (60 * result.exposureDeg).toFixed(3)
    }
    return {
      name,
      'alt °': reading.altitudeDeg.toFixed(2),
      'speed °/s': reading.angularDegS.toFixed(3),
      instant: extent(instant),
      '1 ms': extent(speed),
      '16 ms': extent(video),
      'tracked 16 ms': extent({ ...video, tracking: true }),
      observation: extent(observation),
    }
  }),
)

// Project rays near the optical axis in a 541 CSS-pixel high view, then
// sample a single off-grid sweep at drawing pixel centers. Sum the entire
// kernel, including the wings, independently of display response/clipping.
function sampleImage(fov: number, dpr: number) {
  const observer = chicago
  const head = observer.direction(split.sampleMotion(split.peakMs)!.position).enu
  const lag = observer.direction(split.sampleMotion(split.peakMs - 1)!.position).enu
  const p = magnitude(head),
    q = magnitude(lag)
  const angle =
    2 *
    Math.asin(
      0.5 * Math.hypot(head.x / p - lag.x / q, head.y / p - lag.y / q, head.z / p - lag.z / q),
    )
  const px = (541 * Math.tan(angle)) / (2 * Math.tan((fov * DEG) / 2))
  const profile = opticalProfile(defaultAppearance, dpr)
  const length = dpr * px
  const dy = Math.ceil(profile.radius + 1),
    dx = Math.ceil(profile.radius + length / 2 + 1)
  let total = 0
  for (let y = -dy; y <= dy; y++)
    for (let x = -dx; x <= dx; x++) {
      const weight = sweptKernel(profile, x + 0.37, y + 0.19, length)
      assert(Number.isFinite(weight) && weight >= 0)
      total += weight
    }
  assert(Math.abs(total - 1) < 0.001, 'Sweep lost energy')
  return {
    fov,
    dpr,
    'CSS px/ms': px.toFixed(3),
    'unit input': total.toFixed(6),
    '40× input': (40 * total).toFixed(6),
  }
}
console.log('Projected 1 ms sweep at the Chicago timed split · normalized linear optical profile')
console.table(
  [108, 72, 30, 10, 5, 2, 1].flatMap((fov) => [1, 2].map((dpr) => sampleImage(fov, dpr))),
)

const trials = cases
  .filter((s) => s.flight.model === 'thermal' && s.observer === chicago)
  .map((scene) => {
    const composition = compileComposition(scene.flight, {
      ...ci,
      preferences: { ...ci.preferences, sodium: 4 },
    })
    return {
      scene,
      light: compileMaterialEmission(scene.flight, composition, { lines: 0.5, evolution: false }),
    }
  })
// Compare signed color sums before gamut mapping. Dividing the worst channel
// error by scalar flux keeps this test well-defined for a nearly zero red.
let channelError = 0
for (const { scene, light } of trials) {
  for (const exposure of [video, observation]) {
    const adaptive = frame(scene, scene.at, exposure, light)
    const fine = reference(scene, scene.at, exposure, light)
    for (const channel of ['red', 'green', 'blue'] as const)
      channelError = Math.max(channelError, Math.abs(adaptive[channel] - fine[channel]) / fine.flux)
  }
}
console.log(
  'Largest RGB error / scalar signal at focus · Na 4× · ' + (channelError * 100).toFixed(5) + '%',
)
assert(channelError < 0.01, 'Material color diverged from fine reference')

function timing(name: string, exposure?: ExposureSettings) {
  const times: number[] = []
  let samples = 0
  for (const { scene, light } of trials) {
    const forward = Array.from({ length: 41 }, (_, i) =>
      frame(scene, scene.at + (i - 20) * 2, exposure, light),
    )
    for (let run = 0; run < 5; run++) {
      for (let i = forward.length - 1; i >= 0; i--) {
        const before = performance.now()
        const result = frame(scene, scene.at + (i - 20) * 2, exposure, light)
        times.push(performance.now() - before)
        samples += result.count
        assert.deepEqual(result, forward[i])
      }
    }
  }
  times.sort((a, b) => a - b)
  const percentile = (p: number) => times[Math.ceil(p * times.length) - 1]!.toFixed(4)
  return {
    name,
    queries: times.length,
    samples,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
  }
}
console.log('CPU shutter and material color · one selected flight per query · exact reverse replay')
console.table([
  timing('Legacy'),
  timing('Observation', observation),
  timing('Video', video),
  timing('Tracked video', { ...video, tracking: true }),
])
