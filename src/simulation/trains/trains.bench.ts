// Offline sensitivity and numerical controls. See docs/train-validation.md.
import assert from 'node:assert/strict'
import { DEG, horizontalToEnu } from '../../astronomy/frames'
import { magnitude, subtract } from '../../astronomy/vector'
import { createArrivals, entryRegion, type Entry } from '../arrivals'
import {
  compileComposition,
  compositionProfiles,
  elements,
  sumInventory,
  type CompositionModel,
} from '../composition'
import { flightObserver } from '../flights/observer'
import { breakupDefaults } from '../fragmentation'
import { gmnPhotometry } from '../photometry'
import { numericalSolution, solveTrace, type TraceOptions } from '../solutions'
import { survey, trainPairs } from './fixtures'
import {
  compileTrain,
  defaultTrain,
  inBand,
  sampleTrain,
  trainCurve,
  type TrainRecord,
  windProfiles,
} from './index'
import { exposureMean, toTrainEntry, vaporInLayer } from './study'

const ci = compositionProfiles.ci
const options: Record<string, TraceOptions> = {
  intact: {},
  split: { breakup: breakupDefaults('split') },
  dust: { breakup: breakupDefaults('dust') },
  erosion: { breakup: breakupDefaults('erosion') },
  combined: { breakup: breakupDefaults('combined') },
}
const modes = Object.entries(options)
const median = (xs: number[]) => {
  xs.sort((a, b) => a - b)
  return (xs[Math.floor((xs.length - 1) / 2)]! + xs[Math.floor(xs.length / 2)]!) / 2
}
const round = (x: number) => Number(x.toPrecision(5))
function model(entry: Entry, options: TraceOptions) {
  return compileComposition(numericalSolution(solveTrace(entry, 'thermal', undefined, options)), ci)
}
function verify(c: CompositionModel, r: TrainRecord) {
  assert(!r.partial)
  for (const element of elements) {
    assert(
      Math.abs(r.depositedMg[element] - c.budget.vaporizedMg[element]) <
        1e-9 * c.solution.entry.massMg,
    )
  }
  assert(Math.abs((r.energyJ * gmnPhotometry.efficiency) / c.solution.light.opticalJ - 1) < 1e-8)
  assert.equal(r.bytes, r.deposits.byteLength)
}

console.log('WiPT2 × GMN • selected GEM events • instrument counts only')
console.log(survey)
let maxLayerError = 0
const measurements = modes.flatMap(([mode, settings]) =>
  trainPairs.map((p) => {
    const c = model(toTrainEntry(p.parent), settings)
    const control = model(toTrainEntry(p.control), settings)
    function checkedLayer(m: CompositionModel) {
      const r = compileTrain(m)
      verify(m, r)
      return (lo: number, hi: number) => {
        const mg = sumInventory(vaporInLayer(m, lo, hi))
        const error = Math.abs(mg - sumInventory(inBand(r, lo, hi))) / m.solution.entry.massMg
        maxLayerError = Math.max(maxLayerError, error)
        return mg
      }
    }
    // Only the train parent has measured endpoints. Use the same fixed
    // interval on BOTH sides of every paired comparison.
    const layer = checkedLayer(c)
    const nominal = layer(p.bottomKm, p.topKm)
    const common = (100 * layer(85, 95)) / p.parent.massMg
    const matched = (100 * checkedLayer(control)(85, 95)) / p.control.massMg
    const lo = p.bottomKm + p.bottomErrorKm,
      hi = p.topKm - p.topErrorKm
    return {
      mode,
      parent: p.parent.id,
      control: p.control.id,
      minutes: p.obscured ? '≥' + p.lowerMin : p.lowerMin + '–' + p.upperMin,
      trainKm: [p.bottomKm, p.topKm].map(round).join('–'),
      nominal,
      inner: lo < hi ? sumInventory(vaporInLayer(c, lo, hi)) : 0,
      outer: sumInventory(vaporInLayer(c, p.bottomKm - p.bottomErrorKm, p.topKm + p.topErrorKm)),
      inside: (100 * nominal) / p.parent.massMg,
      common,
      matched,
      heightError: Math.abs(c.solution.light.peak!.altitudeM / 1000 - p.parent.peakKm),
      magError: Math.abs(c.solution.peakMagnitude - p.parent.peakMag),
    }
  }),
)
assert(maxLayerError < 0.0001)
console.log('Measured train layer • intact vapor (mg), edge sensitivity and erosion')
console.table(
  measurements
    .filter((m) => m.mode === 'intact')
    .map((m) => ({
      parent: m.parent,
      control: m.control,
      minutes: m.minutes,
      trainKm: m.trainKm,
      inner: round(m.inner),
      nominal: round(m.nominal),
      outer: round(m.outer),
      erosion: round(
        measurements.find((r) => r.parent === m.parent && r.mode === 'erosion')!.nominal,
      ),
    })),
)
console.log(
  'Medians • % of initial mass in measured layer and common 85–95 km band • absolute parent peak errors',
)
console.table(
  modes.map(([mode]) => {
    const rows = measurements.filter((m) => m.mode === mode)
    const med = (k: 'inside' | 'common' | 'matched' | 'heightError' | 'magError') =>
      round(median(rows.map((m) => m[k])))
    return {
      mode,
      measuredLayer: med('inside'),
      parentBand: med('common'),
      controlBand: med('matched'),
      peakKm: med('heightError'),
      peakMag: med('magError'),
    }
  }),
)
console.log('Max default layer error as fraction of entry mass', round(maxLayerError))

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const entryAt = (t: number) => createArrivals(837294).between(t, t + 1, entryRegion(site, 150))[0]!
const small = entryAt(Date.UTC(2026, 11, 14, 8, 1, 26, 533))
const large = entryAt(Date.UTC(2026, 11, 14, 8, 6, 6, 654))
const timed = {
  breakup: { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 },
}
const histories = [...modes, ['timed', timed] as const].map(([mode, settings]) => ({
  mode,
  c: model(small, settings),
  large: model(large, settings),
}))

console.log('Chicago • vapor in 85–95 km (mg) • CI composition, two fixed entries')
console.log(small.id, small.massMg, large.id, large.massMg)
console.table(
  histories.map(({ mode, c, large }) => {
    verify(large, compileTrain(large))
    const v = vaporInLayer(c, 85, 95)
    return {
      mode,
      smallMg: round(sumInventory(v)),
      Na: round(v.sodium),
      Mg: round(v.magnesium),
      Fe: round(v.iron),
      largeMg: round(sumInventory(vaporInLayer(large, 85, 95))),
    }
  }),
)
console.log('Intact • sodium preference only')
console.table(
  [0.5, 1, 4].map((k) => {
    const c = compileComposition(histories[0]!.c.solution, {
      ...ci,
      preferences: { ...ci.preferences, sodium: k },
    })
    const v = vaporInLayer(c, 85, 95)
    const r = compileTrain(c)
    verify(c, r)
    return {
      k,
      totalMg: round(sumInventory(v)),
      sodiumMicrograms: round(1000 * v.sodium),
      relative60s: round(trainCurve(r, r.endMs + 60000, defaultTrain).light),
    }
  }),
)

const times = [0, 10, 60, 300, 900]
const at = (r: TrainRecord, s: number, wind = defaultTrain.wind) =>
  sampleTrain(r, r.endMs + s * 1000, { ...defaultTrain, wind }, observer, 0.2)
console.log('Chicago • seconds from end of erosion • experimental received units')
const erosion = compileTrain(histories.find((h) => h.mode === 'erosion')!.c)
const replay = [...times].reverse().map((s) => at(erosion, s))
console.table(
  times.map((s) => {
    const a = replay.pop()!
    const east = at(erosion, s, windProfiles.east)
    const maxAge = s + (erosion.endMs - erosion.entryMs) / 1000
    const sigma = (t: number) =>
      Math.sqrt(defaultTrain.radiusM ** 2 + 2 * defaultTrain.diffusivity * t)
    assert(a.sigmaM >= sigma(s) && a.sigmaM <= sigma(maxAge))
    assert(east.displacementM >= 30 * s && east.displacementM <= 30 * maxAge)
    assert.equal(at(erosion, s, windProfiles.still).displacementM, 0)
    assert.deepEqual(at(erosion, s), a)
    return {
      s,
      afterglow: round(a.afterglow),
      persistent: round(a.persistent),
      sigmaM: round(a.sigmaM),
      eastM: round(east.displacementM),
      shearM: round(a.displacementM),
      extentDeg: round(a.extentDeg),
      peakSurface: round(a.peakSurface),
    }
  }),
)
const glow = (t: number) => trainCurve(erosion, t, defaultTrain).afterglow
const frameRatio = exposureMean(erosion.endMs + 6500, glow) / glow(erosion.endMs)
const tau = defaultTrain.afterglowS
const exactRatio = (-tau * Math.expm1(-5 / tau)) / 5
assert(Math.abs(frameRatio / exactRatio - 1) < 0.00003)
console.log(
  'Synthetic WiPT2 frame beginning at flight end • mean / instantaneous intrinsic afterglow',
  round(frameRatio),
  'analytic',
  round(exactRatio),
)

console.log(
  'Max differences over six small-entry histories and five epochs vs 25 m sampling, band vs flight bisection',
)
const reference = histories.map(({ c }) => {
  const record = compileTrain(c, 25)
  return { c, frames: times.map((s) => at(record, s)), band: sumInventory(vaporInLayer(c, 85, 95)) }
})
console.table(
  [200, 100, 50].map((spacingM) => {
    let bandMg = 0,
      fluxPercent = 0,
      arcsec = 0
    for (const { c, frames, band } of reference) {
      const r = compileTrain(c, spacingM)
      verify(c, r)
      bandMg = Math.max(bandMg, Math.abs(sumInventory(inBand(r, 85, 95)) - band))
      times.forEach((s, i) => {
        const a = at(r, s),
          b = frames[i]!
        const chord = magnitude(
          subtract(horizontalToEnu(a.centroid!), horizontalToEnu(b.centroid!)),
        )
        arcsec = Math.max(arcsec, (2 * Math.asin(chord / 2) * 3600) / DEG)
        fluxPercent = Math.max(fluxPercent, 100 * Math.abs(a.flux / b.flux - 1))
      })
    }
    assert(fluxPercent < 1 && arcsec < 60)
    return {
      spacingM,
      bandMg: round(bandMg),
      fluxPercent: round(fluxPercent),
      arcsec: round(arcsec),
    }
  }),
)

function timing(fn: () => unknown, n: number) {
  for (let i = 0; i < 3; i++) fn()
  const samples = Array.from({ length: n }, () => {
    const t = performance.now()
    fn()
    return performance.now() - t
  })
  return { median: round(median(samples)), p95: round(samples[Math.ceil(0.95 * n) - 1]!) }
}
console.log('Warm CPU ms • 15 compiles, 40 samples • typed payload only')
console.table(
  histories.map(({ mode, c }) => {
    const r = compileTrain(c)
    const compile = timing(() => compileTrain(c), 15)
    const sample = timing(() => at(r, 60), 40)
    return {
      mode,
      packets: r.count,
      bytes: r.bytes,
      compile: compile.median,
      p95Compile: compile.p95,
      sample: sample.median,
      p95Sample: sample.p95,
    }
  }),
)
