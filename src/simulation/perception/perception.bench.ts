// Offline numerical and sensitivity checks. The detector's reference reports
// and the simulated observer's adjustable history have independent controls.
import assert from 'node:assert/strict'
import csv from '../../assets/catalog-hyg41.csv?raw'
import { DEG, horizontalToEnu, wrapDegrees, type Horizontal } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { dot } from '../../astronomy/vector'
import { parseCatalog } from '../../renderer/catalog'
import { recoveryChart } from '../../observer/recoveryPlot'
import { clearHorizon } from '../../landscapes/obstruction'
import { breakupDefaults } from '../fragmentation/settings'
import { geminidShower } from '../showers'
import { createFlashField, defaultFlash, sampleFlash, type SurfaceBeam } from '../illumination'
import { flights, observer, site, small } from '../illumination/examples'
import { numericalSolution, solveTrace, traceBytes, type FlightSolution } from '../solutions'
import { directLight, integrateSky } from '../surfaces'
import { defaultConditions, environment } from '../visibility/environment'
import { environmentAtPeak } from '../visibility/sightings'
import { createStarStudy, readStar } from './catalog'
import { compilePerception } from './history'
import { defaultPerception, type PerceptionSettings } from './types'

const catalog = parseCatalog(csv)
assert.equal(catalog.length, 8870)
const study = createStarStudy(catalog)
const selected = [112519, 760, 104756].map((hip) => catalog.find((s) => s.hip === hip)!)
const flash = { ...defaultFlash, mode: 'physical' as const }
const k = defaultConditions.extinction
const field = createFlashField()
const round = (n: number) => Number(n.toPrecision(5))
const skyAt = (ms: number) =>
  environment(observeAt({ site, epochUtcMs: Math.floor(ms / 1000) * 1000 }, 0))
function incident(f: FlightSolution, t = f.peakMs) {
  const beams: SurfaceBeam[] = []
  const sample = sampleFlash(f, t, observer, flash, k, undefined, null, undefined, (b) =>
    beams.push(b),
  )
  return {
    beams,
    direction: sample.direction!,
    grid: field(sample.sources, flash, k, site.elevationM),
  }
}
const away = (d: Horizontal) => ({ ...d, azimuthDeg: wrapDegrees(d.azimuthDeg + 180) })
function compile(
  f: FlightSolution,
  settings: PerceptionSettings,
  blocked?: (d: Horizontal) => boolean,
) {
  return compilePerception(
    f,
    observer,
    environmentAtPeak(f, site, defaultConditions),
    flash,
    settings,
    blocked,
  )
}

console.log('Chicago • fixed gaze toward the intrinsic peak or opposite azimuth • open horizon')
console.table(
  Object.entries(flights).flatMap(([name, f]) => {
    const d = incident(f).direction
    return [d, away(d)].map((gaze, i) => {
      const options = { ...defaultPerception, gaze }
      const h = compile(f, options)
      const end = h.sample(f.endMs)
      const last = h.sample(f.endMs + 60000)
      assert.deepEqual(h.sample(f.entry.utcMs - 1).exposureLuxS, 0)
      assert.deepEqual(h.sample(f.endMs), end)
      assert.equal(last.exposureLuxS, end.exposureLuxS)
      assert(last.deficitMag <= end.deficitMag)
      if (h.recoveredMs !== null) assert(h.sample(h.recoveredMs).deficitMag <= 0.050001)
      return {
        name,
        gaze: i ? 'away' : 'toward',
        knots: h.times.length,
        directMicroLuxS: round(end.accumulatedDirectLuxS * 1e6),
        skyMicroLuxS: round(end.accumulatedSkyLuxS * 1e6),
        peakLossMag: round(h.peakDeficitMag),
        endLossMag: round(end.deficitMag),
        residual10s: round(h.sample(f.endMs + 10000).deficitMag),
        recoveryS: h.recoveredMs === null ? '—' : round((h.recoveredMs - f.endMs) / 1000),
      }
    })
  }),
)

// Independent 4 ms midpoint integration. Sum each branch directly against
// the eye plane and use the full angular grid's positive-cosine integral.
console.log('Exposure error vs 4 ms midpoint + sky quadrature • % of reference dose')
console.table(
  [flights.reference, flights.bright, flights.trial].flatMap((f, index) => {
    const d = incident(f).direction
    const rows = [d, away(d)].map((gaze) => ({ gaze, n: horizontalToEnu(gaze), direct: 0, sky: 0 }))
    for (let t = f.entry.utcMs; t < f.endMs; t += 4) {
      const dt = Math.min(4, f.endMs - t)
      const { beams, grid } = incident(f, t + dt / 2)
      for (const row of rows) {
        row.direct += (directLight(beams, row.n)[3] * dt) / 1000
        if (grid) row.sky += (integrateSky(grid, row.n)[3] * dt) / 1000
      }
    }
    return rows.map(({ gaze, direct, sky }, i) => {
      const expected = direct + sky
      const end = compile(f, { ...defaultPerception, gaze }).sample(f.endMs)
      const skyError = 100 * Math.abs(end.accumulatedSkyLuxS / sky - 1)
      const totalError = 100 * Math.abs(end.exposureLuxS / expected - 1)
      assert(totalError < 5 && skyError < 5)
      return {
        flight: ['reference', 'bright', 'trial'][index],
        gaze: i ? 'away' : 'toward',
        referenceMicroLuxS: round(expected * 1e6),
        skyError: round(skyError),
        totalError: round(totalError),
      }
    })
  }),
)

const f = flights.trial,
  peak = incident(f)
const facing = { ...defaultPerception, gaze: peak.direction }
const history = compile(f, facing)
console.log('1 kg • fixed gaze along the source meridian and opposite its azimuth')
console.table(
  [0, 5, 15, 30, 180].map((deg) => {
    const gaze =
      deg === 180
        ? away(peak.direction)
        : { ...peak.direction, altitudeDeg: peak.direction.altitudeDeg + deg }
    const h = compile(f, { ...facing, gaze })
    const q = h.sample(f.peakMs)
    const cosine = dot(horizontalToEnu(gaze), horizontalToEnu(peak.direction))
    assert(Math.abs(cosine - Math.cos(q.separationDeg! * DEG)) < 1e-8)
    return {
      angleDeg: round(q.separationDeg!),
      directMicroLux: round(q.directLux * 1e6),
      veilCdM2: round(q.glareCdM2),
      ambientMicroLux: round(q.ambientLux * 1e6),
      peakLossMag: round(h.peakDeficitMag),
    }
  }),
)
const darkTrial = numericalSolution(
  solveTrace(small, 'experiment', { ...f.experiment!, efficiencyPercent: 0 }),
)
const dark = compile(darkTrial, facing)
assert.equal(dark.sample(dark.endMs).exposureLuxS, 0)
assert.equal(dark.peakDeficitMag, 0)
const masked = compile(f, facing, () => true)
const partial = compile(f, { ...facing, initialMag: 2 })
const noResponse = compile(f, { ...facing, strength: 0 })
const noGlare = compile(f, { ...facing, glare: false })
assert.equal(masked.sample(f.endMs).accumulatedDirectLuxS, 0)
assert(masked.sample(f.endMs).accumulatedSkyLuxS > 0)
assert.equal(noResponse.peakDeficitMag, 0)
assert.equal(noGlare.peakDeficitMag, history.peakDeficitMag)
assert.equal(partial.sample(f.entry.utcMs).deficitMag, 2)
console.log('1 kg • controls • common orientation')
console.table(
  Object.entries({ default: history, dark, masked, partial, noResponse, noGlare }).map(
    ([name, h]) => {
      const state = h.sample(f.peakMs)
      return {
        name,
        entryMag: h.sample(h.startMs).deficitMag,
        exposureMicroLuxS: round(h.sample(h.endMs).exposureLuxS * 1e6),
        lossAtPeak: round(state.deficitMag),
        veilAtPeakCdM2: round(state.glareCdM2),
        limitAtPeak: round(state.effectiveLimitMag),
      }
    },
  ),
)

console.log(
  'Catalog V margins and counts • 52.5° radius at fixed peak direction • observer mode independent',
)
const sky = skyAt(f.peakMs)
console.table(
  [
    f.entry.utcMs - 1,
    f.peakMs,
    f.endMs + 1,
    ...[1, 5, 15, 30, 60, 300].map((t) => f.endMs + 1000 * t),
  ].map((t) => {
    const current = skyAt(t)
    const s = history.sample(t)
    const { grid, beams } = t === f.peakMs ? peak : { grid: null, beams: [] }
    const reading = study(current, facing, s, grid, beams, selected[0]!)
    const margins = Object.fromEntries(
      selected.map((star) => {
        const target = study(current, facing, s, grid, beams, star).target!
        assert(!target.blocked && target.inField)
        if (!grid) assert.deepEqual(readStar(star, star, current, facing, s, 0, beams), target)
        return ['HIP ' + star.hip, round(target.marginMag)]
      }),
    )
    assert(
      reading.visibleCount <= reading.contrastCount &&
        reading.contrastCount <= reading.baselineCount,
    )
    return {
      utc: new Date(t).toISOString().slice(11, 23),
      lossMag: round(s.deficitMag),
      baseline: reading.baselineCount,
      contrast: reading.contrastCount,
      visible: reading.visibleCount,
      lost: reading.lostCount,
      ...margins,
    }
  }),
)
const atPeak = history.sample(f.peakMs)
const check = study(sky, facing, atPeak, peak.grid, peak.beams, selected[2]!)
const repeated = study(
  sky,
  { ...facing, mode: 'diagnostic' },
  atPeak,
  { ...peak.grid!, gain: 10000 },
  peak.beams,
  selected[2]!,
)
assert.deepEqual(check, repeated)
// Only test the post-flight threshold. A target could have reappeared
// earlier during the flare. Follow the renderer's whole-second orientation.
console.log('First nonnegative margin after the trial • 10 ms time grid')
console.table(
  selected.map((star) => {
    let current = sky
    for (let dt = 1; dt <= 60001; dt += 10) {
      const t = f.endMs + dt
      if (t - current.sky.utcMs >= 1000) current = skyAt(t)
      const target = readStar(star, star, current, facing, history.sample(t), 0, [])
      if (target.marginMag >= 0) return { hip: star.hip, seconds: dt / 1000 }
    }
    return { hip: star.hip, seconds: null }
  }),
)
console.log('Timing • median and 95th percentile milliseconds after 5 warmups')
function time(name: string, n: number, run: (i: number) => unknown) {
  const times = []
  for (let i = -5; i < n; i++) {
    const start = performance.now()
    run(i)
    if (i >= 0) times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  return {
    name,
    n,
    p50: round(times[Math.floor(0.5 * n)]!),
    p95: round(times[Math.floor(0.95 * n)]!),
  }
}
const late = history.sample(f.endMs + 1000)
console.table([
  time('compile 1 kg, warm sky path', 30, () => compile(f, facing)),
  time('compile combined, warm sky path', 20, () => compile(flights.combined, facing)),
  time('random in-flight query', 1000, (i) =>
    history.sample(f.entry.utcMs + ((f.endMs - f.entry.utcMs) * ((i * 769) % 1000)) / 1000),
  ),
  time('post-flight query', 1000, (i) => history.sample(f.endMs + 1000 + i)),
  time('catalog reprojection', 40, (i) =>
    study(skyAt(f.endMs + i * 1000), facing, late, null, [], selected[2]!),
  ),
  time('catalog with peak field', 150, () =>
    study(sky, facing, atPeak, peak.grid, peak.beams, selected[2]!),
  ),
  time('catalog during recovery', 150, () => study(sky, facing, late, null, [], selected[2]!)),
])

// Isolate history compilation, projection and graph generation. No browser
// scheduling, GPU work or diagnostic solve is included in the timing rows.
console.log('Recovery edits · Chicago Geminid · peak field and 60-second timeline')
const erosion = breakupDefaults('erosion')
for (const workload of ['intact', 'erosion', 'slow entry'] as const) {
  const slow = workload === 'slow entry'
  const trace = solveTrace(
    small,
    'experiment',
    {
      ...flights.trial.experiment!,
      massMg: small.massMg,
      speedKmS: slow ? 20 : small.relativeKmS,
    },
    workload === 'intact'
      ? {}
      : {
          breakup: slow
            ? {
                ...erosion,
                trigger: 'time',
                threshold: 0,
                erosion: 100,
                batches: 8,
                bins: 16,
              }
            : erosion,
        },
  )
  const flight = numericalSolution(trace)
  const env = environmentAtPeak(flight, site, defaultConditions)
  const settings = { ...defaultPerception, gaze: { azimuthDeg: 5, altitudeDeg: 50 } }
  const h = compile(flight, settings)
  const state = h.sample(flight.peakMs)
  const { grid, beams } = incident(flight)
  const target = selected[2]!
  const input = {
    history: h,
    observer,
    configured: settings,
    environment: env,
    star: target,
    target,
  }
  const timeline = {
    start: h.startMs - 1000,
    stop: h.endMs + 60000,
    thermal: flight,
    shower: geminidShower,
    appearance: { illumination: flash },
  }
  const tracks = flight.system?.branches.length ?? 1
  if (slow) assert.equal(tracks, 137)
  console.log(workload, tracks, 'tracks', round(traceBytes(trace) / 1048576), 'MiB')
  console.table([
    time('history after gaze edit', 9, (i) =>
      compilePerception(flight, observer, env, flash, {
        ...settings,
        gaze: { azimuthDeg: i + 8, altitudeDeg: 50 },
      }),
    ),
    time('catalog with peak field', 30, () => study(env, settings, state, grid, beams, target)),
    time('loss chart', 9, () => recoveryChart(timeline, input, clearHorizon, 'loss')),
    time('star margin chart', 9, () => recoveryChart(timeline, input, clearHorizon, 'margin')),
  ])
}
