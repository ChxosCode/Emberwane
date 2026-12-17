import assert from 'node:assert/strict'
import { ecefToGeodetic } from '../../astronomy/earth'
import { createArrivals, entryRegion } from '../arrivals'
import { integrateFlight, LIGHT_HISTORY_MS } from '../flights/exposure'
import { flightObserver, receivedMagnitude } from '../flights/observer'
import { breakupDefaults, componentSolution } from '../fragmentation'
import {
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
  type FlightSolution,
  type MotionSolution,
  type TraceOptions,
} from '../solutions'
import { defaultConditions } from '../visibility/environment'
import { assessSolution, environmentAtPeak } from '../visibility/sightings'
import { emissionReading } from './diagnostics'
import {
  compileEmission,
  emissionProfiles,
  firstNm,
  spectrumColor,
  spectrumY,
  swatch,
  type EmissionModel,
  type RGB,
} from './index'
import { geminidLines } from './observations'

const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const chicago = flightObserver(site)
const k = defaultConditions.extinction
const entry = createArrivals(837294).between(t, t + 1, entryRegion(site, 150))[0]!
const v = entry.relativeKmS
const reference = compileEmission(emissionProfiles.geminid)
const evolving = compileEmission({ ...emissionProfiles.geminid, evolution: true })

function close(x: number, y: number) {
  assert(Math.abs(x - y) < 1e-10, x + ' differs from ' + y)
}

// A round trip checks the template construction. The source observations
// constrain only two ratios. The continuum and screen colors remain modeled.
function compareLines(id: string, { sodium, iron }: { sodium: number; iron: number }) {
  const settings = { sodium, iron, evolution: false }
  const pure = compileEmission({ ...settings, lines: 1 })
  const bins = pure.spectrum(v, v)
  const area = (lo: number, hi: number) =>
    bins.subarray(lo - firstNm, hi - firstNm + 1).reduce((a, b) => a + b, 0)
  const mg = area(518, 519)
  close(area(589, 590) / mg, sodium)
  close(area(526, 545) / mg, iron)
  const color = (lines: number) => compileEmission({ ...settings, lines }).color(v, v)
  const rgb = color(0.5)
  return {
    id,
    'Na/Mg': sodium.toFixed(4),
    'Fe/Mg': iron.toFixed(4),
    '25%': swatch(color(0.25)),
    '50%': swatch(rgb),
    '100%': swatch(pure.color(v, v)),
    '50% needs compression': rgb.some((c) => c < 0 || c > 2),
    '100% needs compression': pure.color(v, v).some((c) => c < 0 || c > 2),
  }
}
console.log('Line ratios and modeled swatches · varying line share of Y · preview Y = 0.5')
console.table([
  compareLines('GEM', emissionProfiles.geminid),
  compareLines('Normal Na', emissionProfiles.normal),
  compareLines('Zero Na', emissionProfiles.depleted),
  ...geminidLines.map(({ id, mg, na, fe }) => compareLines(id, { sodium: na / mg, iron: fe / mg })),
])

function solve(label: string, o: TraceOptions = {}) {
  const full = numericalSolution(solveTrace(entry, 'thermal', undefined, o))
  const compact = motionSolution(solveMotion(entry, 'thermal', o.profile, 0, o.breakup))
  return { label, full, compact }
}
const split = solve('Timed split', {
  breakup: { ...breakupDefaults('split'), trigger: 'time', threshold: 1.15 },
})
const trials = [
  solve('Intact'),
  solve('Variable', { profile: 'variable' }),
  solve('Mixture', { profile: 'mixture' }),
  split,
  solve('Dust', { breakup: breakupDefaults('dust') }),
  solve('Combined', { breakup: breakupDefaults('combined') }),
]

function expose(flight: FlightSolution | MotionSolution, utcMs: number, model?: EmissionModel) {
  let flux = 0,
    r = 0,
    g = 0,
    b = 0,
    count = 0
  integrateFlight(
    flight,
    chicago,
    utcMs,
    (_, head, wake, _source, color) => {
      count++
      const light = head + wake
      flux += light
      if (color) {
        r += light * color[0]
        g += light * color[1]
        b += light * color[2]
      }
    },
    k,
    model,
  )
  const rgb: RGB | null = model && flux > 0 ? [r / flux, g / flux, b / flux] : null
  return { count, flux, rgb }
}

// Compare frame totals at the same fractional UTC before and after rewinding.
// Neither the solver nor sighting assessment receives an emission setting.
const profiles = [
  ...Object.values(emissionProfiles).map(compileEmission),
  ...geminidLines.map(({ mg, na, fe }) =>
    compileEmission({ ...emissionProfiles.geminid, sodium: na / mg, iron: fe / mg }),
  ),
  evolving,
]
function check({ label, full, compact }: ReturnType<typeof solve>) {
  const { light, peakMs } = full
  const env = environmentAtPeak(full, site, defaultConditions)
  const sighting = assessSolution(full, chicago, env)
  const visits = [peakMs - 15, peakMs, peakMs + 25, full.endMs + 10, full.endMs + LIGHT_HISTORY_MS]
  for (const model of profiles) {
    const frames = visits.map((utc) => {
      const classic = expose(compact, utc)
      const trial = expose(compact, utc, model)
      assert.equal(trial.count, classic.count)
      assert.equal(trial.flux, classic.flux)
      const reading = emissionReading(full, chicago, utc, k, model)
      assert.deepEqual(reading.exposure, trial.rgb)
      for (const color of [reading.intrinsic, reading.received, reading.exposure]) {
        if (color)
          close(
            0.21263900587151 * color[0] +
              0.715168678767756 * color[1] +
              0.072192315360734 * color[2],
            1,
          )
      }
      if (reading.spectrum) {
        close(spectrumY(reading.spectrum), 1)
        const rgb = spectrumColor(reading.spectrum)
        rgb.forEach((channel, i) => close(channel, reading.intrinsic![i]!))
      }
      return trial
    })
    for (let i = visits.length - 1; i >= 0; i--)
      assert.deepEqual(expose(full, visits[i]!, model), frames[i])
  }
  assert.deepEqual(assessSolution(compact, chicago, env), sighting)
  assert.deepEqual(full.light, compact.light)
  const reading = emissionReading(full, chicago, peakMs, k, evolving)
  return {
    label,
    peakW: light.peak!.opticalW.toFixed(2),
    opticalJ: light.opticalJ.toFixed(3),
    widthMs: (light.fwhmS! * 1000).toFixed(2),
    bestMag: sighting.receivedMag.toFixed(3),
    source: swatch(reading.intrinsic!),
    received: swatch(reading.received!),
    exposure: swatch(reading.exposure!),
  }
}
console.log(
  'Chicago ·',
  entry.id,
  '· evolving color at intrinsic peak · fixed broadband photometry',
)
console.table(trials.map(check))

const event = split.full
const parent = componentSolution(event, event.system!.branches[0]!.id)!
const start = parent.endMs
// Search the full exposure, then refine the best millisecond locally.
let brightest = start,
  maximum = 0
function probe(utcMs: number) {
  const { flux } = expose(event, utcMs)
  if (flux > maximum) {
    maximum = flux
    brightest = utcMs
  }
}
for (let utc = event.onsetMs; utc <= event.endMs + LIGHT_HISTORY_MS; utc++) probe(utc)
const coarse = brightest
for (let i = -100; i <= 100; i++) probe(coarse + i / 100)
console.log('Timed split · integrated whole-event light before pixel response · k =', k)
console.table(
  [start, event.peakMs, start + 10, brightest, start + 50, start + LIGHT_HISTORY_MS].map((utc) => {
    const { flux } = expose(event, utc, evolving)
    const prior = expose(parent, utc, evolving).flux
    const fragments = componentSolution(event, event.system!.branches[1]!.id)!
    close(prior + expose(fragments, utc, evolving).flux, flux)
    return {
      afterSplitMs: (utc - start).toFixed(3),
      wattsNow: event.sample(utc)!.opticalW.toFixed(2),
      exposure: flux.toFixed(6),
      parentPercent: ((100 * prior) / flux).toFixed(3),
    }
  }),
)

const peakSite = ecefToGeodetic(event.sampleMotion(event.peakMs)!.position)
console.log('Same timed peak · constant Geminid profile · observer and extinction sensitivity')
console.table(
  [
    { label: 'Below peak', observer: flightObserver({ ...peakSite, elevationM: 180 }) },
    { label: 'Chicago', observer: chicago },
    { label: 'Farther south', observer: flightObserver({ ...site, latitudeDeg: 39 }) },
  ].flatMap(({ label, observer }) =>
    [0, k, 0.5].map((extinction) => {
      const r = emissionReading(event, observer, event.peakMs, extinction, reference)
      return {
        label,
        extinction,
        altitudeDeg: observer.measureSolution(event, event.peakMs)!.altitudeDeg.toFixed(2),
        mag: receivedMagnitude(observer, event, event.peakMs, extinction).toFixed(3),
        source: swatch(r.intrinsic!),
        received: swatch(r.received!),
      }
    }),
  ),
)

// One active compact flight per query. Use identical peak-centered phases
// and an untimed warmup in all three cases. No telemetry or GPU work.
function measure(label: string, model?: EmissionModel) {
  const times: number[] = []
  let count = 0
  for (let run = 0; run < 6; run++) {
    for (const { compact } of trials) {
      for (let i = -20; i <= 35; i++) {
        const at = compact.peakMs + i * 5
        const start = performance.now()
        const frame = expose(compact, at, model)
        if (run) {
          times.push(performance.now() - start)
          count += frame.count
        }
      }
    }
  }
  times.sort((a, b) => a - b)
  const percentile = (p: number) => times[Math.ceil(p * times.length) - 1]!.toFixed(4)
  return {
    label,
    queries: times.length,
    samples: count,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
  }
}
console.log('CPU only · compact trajectory exposure and linear sum · one event per query')
console.table([measure('Classic'), measure('Spectral', reference), measure('Evolving', evolving)])
