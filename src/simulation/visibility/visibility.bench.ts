// Reproducible scientific comparison, deliberately separate from frame timing.
import type { ObserverSite } from '../../astronomy/earth'
import { enuToHorizontal, rotate } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { createArrivals, entryRegion } from '../arrivals'
import { geminidKinematics, meanStream } from '../arrivals/kinematics'
import { createFlight } from '../flights/model'
import { flightObserver } from '../flights/observer'
import { prepareShower, type ShowerDefinition } from '../showers'
import { perseidMorning, perseidWindows } from '../showers/perseidBench'
import { perseidDefinition } from '../showers/perseidDefinition'
import { empiricalSolution } from '../solutions'
import { extinctionMag } from './atmosphere'
import { defaultConditions, environment, type Conditions } from './environment'
import { perceptionProbability } from './perception'
import { createSightings } from './sightings'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const overhead = { latitudeDeg: 32.256, longitudeDeg: -96.653, elevationM: 180 }
const minutes = 15
const seeds = 16
const start = Date.UTC(2026, 11, 14, 8)
const minute = 60_000
const durations: number[] = []

function mean(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0) / xs.length
}

function compare(
  label: string,
  site: ObserverSite,
  epochUtcMs: number,
  options: Partial<Conditions>,
) {
  const conditions = { ...defaultConditions, ...options }
  const sky = observeAt({ site, epochUtcMs }, 30 * minutes)
  const source = meanStream(geminidKinematics, sky.solarLongitudeJ2000Deg).radiant
  const radiant = enuToHorizontal(rotate(source, sky.eciToEnu))
  const env = environment(sky, conditions)
  const observer = flightObserver(site)
  const expected: number[] = []
  const detected: number[] = []
  const bins = [0, 0, 0, 0]
  let sumMagnitude = 0
  let sourcesAt2 = 0
  let sourcesAt3 = 0
  let passing = 0
  for (let i = 0; i < seeds; i++) {
    const query = createSightings(site, 837294 + i)
    let n = 0
    let seen = 0
    for (let j = 0; j < minutes; j++) {
      const at = epochUtcMs + minute * j
      const before = performance.now()
      const events = query(at, at + minute, conditions)
      durations.push(performance.now() - before)
      for (const event of events) {
        if (!Number.isFinite(event.receivedMag)) continue
        if (event.flight.peakMagnitude <= 2) sourcesAt2++
        if (event.flight.peakMagnitude <= 3) sourcesAt3++
        if (!event.inField) continue
        const point = observer.measure(event.flight, event.referenceMs)
        const mag =
          point.apparentMag +
          extinctionMag(point.altitudeDeg, conditions.extinction) -
          conditions.extinction
        const p = event.referenceProbability
        // A monotone lookup lets us test the actual per-flight limit,
        // even during the rapid change in brightness at twilight.
        if (p >= perceptionProbability(0)) passing++
        n += p
        if (event.seen) seen++
        sumMagnitude += p * mag
        const index = mag < 0 ? 0 : mag < 2 ? 1 : mag < 4 ? 2 : 3
        bins[index] = bins[index]! + p
      }
    }
    expected.push((n * 60) / minutes)
    detected.push((seen * 60) / minutes)
  }
  const hours = (seeds * minutes) / 60
  const rate = mean(expected)
  const se = Math.sqrt(mean(expected.map((x) => (x - rate) ** 2)) / (seeds - 1))
  const count = rate * hours
  return {
    label,
    radiant: radiant.altitudeDeg.toFixed(1),
    lm: env.zenith.limit.toFixed(2),
    cutoff: (passing / hours).toFixed(1),
    expected: rate.toFixed(1),
    se: se.toFixed(1),
    seen: mean(detected).toFixed(1),
    r: (sourcesAt3 / sourcesAt2).toFixed(2),
    meanMag: count ? (sumMagnitude / count).toFixed(2) : '—',
    'mag % (<0, 0–2, 2–4, ≥4)': count
      ? bins.map((n) => ((100 * n) / count).toFixed(1)).join(' / ')
      : '—',
  }
}

const peak = start + 22.5 * minute
const moon = Date.UTC(2024, 11, 14, 8)
const manual = { limit: 6.5 }
console.log(`Geminids • ${seeds} seeds × ${minutes} minutes per case • rates per hour`)
console.table([
  compare('Zenith', overhead, peak, manual),
  compare('30° radiant', { ...overhead, latitudeDeg: -27.744 }, peak, manual),
  ...[6.5, 5.5, 4.5, 3.5].map((limit) => compare('Chicago ' + limit, chicago, start, { limit })),
  compare('Chicago auto', chicago, start, {}),
  compare('Haze', chicago, start, { extinction: 0.5 }),
  compare('City', chicago, start, { skyMag: 17 }),
  compare('Moon 2024', chicago, moon, {}),
  compare('Moon off 2024', chicago, moon, { moonlight: false }),
  compare('Twilight', chicago, start + 240 * minute, {}),
  compare('Day', chicago, start + 480 * minute, {}),
])
durations.sort((a, b) => a - b)
console.log('One-minute query CPU ms', {
  median: durations[Math.floor(durations.length / 2)]!.toFixed(2),
  p95: durations[Math.floor(durations.length * 0.95)]!.toFixed(2),
})

const perSeeds = Array.from({ length: 8 }, (_, i) => 837294 + i)
const perMinutes = 2

// Only the last anchor changes. Keep scatter, arrival IDs and the independent
// perception draws paired across all three estimates of the faint geometry.
function alternative(span: 1 | 0.4) {
  const model = perseidDefinition.models.empirical!
  const [, begin, end, fraction] = model.anchors.at(-2)!
  const [mag, , , peak, scatter] = model.anchors.at(-1)!
  // The deliberately short case tests 40% even below the 5 km target
  // of the adopted model. The shared 2 km minimum still applies.
  const last = [
    mag,
    begin,
    begin - span * (begin - end),
    span === 1 ? fraction : peak,
    scatter,
  ] as const
  return prepareShower({
    ...perseidDefinition,
    models: {
      ...perseidDefinition.models,
      empirical: { ...model, anchors: [...model.anchors.slice(0, -1), last] },
    },
  })
}

const cases = [
  { name: 'fixed', shower: alternative(1) },
  { name: '60%', shower: perseidDefinition },
  { name: '40%', shower: alternative(0.4) },
]

// Every definition gets its own whole-sky query. Assign to each model's
// intrinsic peak minute even if an event crosses the reporting boundary.
function visibility({ site, start, label }: typeof perseidMorning, shower: ShowerDefinition) {
  const times: number[] = []
  let peaks = 0,
    candidates = 0,
    faint = 0,
    expected = 0,
    seen = 0
  for (const seed of perSeeds) {
    const query = createSightings(site, seed, undefined, shower)
    for (let i = 0; i < perMinutes; i++) {
      const at = start + i * minute
      const before = performance.now()
      const events = query(at, at + minute, { ...defaultConditions, ...manual })
      times.push(performance.now() - before)
      peaks += events.length
      for (const event of events) {
        if (event.probability > 0) candidates++
        expected += event.referenceProbability
        if (event.flight.peakMagnitude >= 2) faint += event.referenceProbability
        if (event.seen) seen++
      }
    }
  }
  times.sort((a, b) => a - b)
  const hours = times.length / 60
  return {
    label,
    peaksPerMin: (peaks / times.length).toFixed(1),
    candidatesPerMin: (candidates / times.length).toFixed(1),
    expectedPerHour: (expected / hours).toFixed(3),
    faintPerHour: (faint / hours).toFixed(3),
    seenPerHour: (seen / hours).toFixed(2),
    medianMs: times[Math.floor(times.length / 2)]!.toFixed(2),
    p95Ms: times[Math.floor(times.length * 0.95)]!.toFixed(2),
  }
}

console.log('Perseids · Aug 13 UTC · seeds 837294–837301 × 2 minutes · reference field +6.5')
const ratesByWindow = new Map(perseidWindows.map((w) => [w, visibility(w, perseidDefinition)]))
console.table([...ratesByWindow.values()])

// Local physical sample by entry time. Select faint IDs once before varying
// the flight, independently of the field of view or observer probability.
const region = entryRegion(perseidMorning.site, 150)
const faint = perSeeds
  .flatMap((seed) =>
    createArrivals(seed, perseidDefinition).between(
      perseidMorning.start,
      perseidMorning.start + perMinutes * minute,
      region,
    ),
  )
  .filter((e) => {
    const flight = createFlight(e, perseidDefinition)
    return flight && flight.peakMagnitude >= 2
  })

function median(xs: number[]) {
  xs.sort((a, b) => a - b)
  return (xs[Math.floor((xs.length - 1) / 2)]! + xs[Math.floor(xs.length / 2)]!) / 2
}

console.log(
  'Chicago 08 · medians for',
  faint.length,
  'local entries at +2 or fainter · field rates over the full sky query',
)
console.table(
  cases.map(({ name, shower }) => {
    const flights = faint.map((e) => {
      const f = empiricalSolution(e, shower)
      if (!f?.light.peak) throw new Error('Missing faint solution for ' + e.id)
      return {
        duration: f.endMs - f.onsetMs,
        peakKm: f.light.peak.altitudeM / 1000,
        energy: f.light.opticalJ,
      }
    })
    const rates =
      shower === perseidDefinition
        ? ratesByWindow.get(perseidMorning)!
        : visibility(perseidMorning, shower)
    return {
      span: name,
      durationMs: median(flights.map((f) => f.duration)).toFixed(2),
      peakKm: median(flights.map((f) => f.peakKm)).toFixed(3),
      opticalJ: median(flights.map((f) => f.energy)).toFixed(4),
      expectedPerHour: rates.expectedPerHour,
      faintPerHour: rates.faintPerHour,
    }
  }),
)
