import { perseids } from '../showers/perseids'
import { createArrivals, entryRegion, geminids, type Shower } from './index'

const december = Date.UTC(2026, 11, 14, 8)
const peak = Date.UTC(2026, 7, 13, 2)
const morning = Date.UTC(2026, 7, 13, 8)
const chicago = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
const horizon = entryRegion({ latitudeDeg: 0, longitudeDeg: -123, elevationM: 0 }, 150)
const hidden = entryRegion({ latitudeDeg: -40, longitudeDeg: -87.6298, elevationM: 0 }, 150)

// Vite bundles this script for Node, avoiding test-runner hooks in tight loops.
// Complete every sweep so mean counts are independent of machine speed.
function benchmark(name: string, start: number, query: (t: number) => number) {
  for (let i = 0; i < 20; i++) query(start + i * 1000)
  const samples: number[] = []
  let sum = 0
  const until = performance.now() + 500
  do {
    for (let i = 0; i < 120; i++) {
      const t = start + i * 1000
      const before = performance.now()
      sum += query(t)
      samples.push(performance.now() - before)
    }
  } while (performance.now() < until)
  samples.sort((a, b) => a - b)
  const percentile = (q: number) => samples[Math.floor(samples.length * q)]!.toFixed(3)
  return {
    name,
    startUtc: new Date(start).toISOString().slice(0, 16),
    samples: samples.length,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
    meanCount: (sum / samples.length).toFixed(2),
  }
}

function workloads(shower: Shower, seed: number) {
  const sky = createArrivals(seed, shower)
  return {
    local(start: number, site = 'Chicago', region = chicago) {
      const name = shower.id + ' · ' + site
      return [
        benchmark(name + ' · recent 12 s', start, (t) => sky.recent(t, 12_000, region).length),
        benchmark(
          name + ' · 60 s + 12 s history',
          start,
          (t) => sky.between(t - 12_000, t + 60_000, region).length,
        ),
      ]
    },
    global(start: number) {
      return [
        benchmark(shower.id + ' · Global · 1 s', start, (t) => sky.between(t, t + 1000).length),
        benchmark(shower.id + ' · 1000 km² perpendicular · 1 h expected', start, (t) =>
          sky.expectedCount(t, t + 3_600_000, 1000),
        ),
      ]
    },
  }
}

const gem = workloads(geminids, 374740)
const per = workloads(perseids, 6) // Includes a grazer with the mean radiant below the horizon.
console.table([
  ...gem.local(december),
  ...gem.global(december),
  ...per.local(peak),
  ...per.local(morning),
  ...per.local(morning, 'Equator', horizon),
  ...per.local(morning, '40° S', hidden),
  ...per.local(Date.UTC(2026, 6, 23, 8)),
  ...per.local(Date.UTC(2026, 7, 21, 8)),
  ...per.global(morning),
])

// Independent one-minute samples without cache history or overlapping windows.
function chicagoMinute(shower: Shower, start: number) {
  const seeds = 100
  let all = 0
  let above = 0
  for (let seed = 1; seed <= seeds; seed++) {
    const entries = createArrivals(seed, shower).between(start, start + 60_000, chicago)
    all += entries.length
    above += entries.filter((e) => e.massMg >= 0.2).length
  }
  return {
    shower: shower.id,
    startUtc: new Date(start).toISOString(),
    meanEntries: all / seeds,
    'mean ≥0.2 mg': above / seeds,
  }
}

console.log('Chicago · 150 km · physical entries per minute · seeds 1–100')
console.table([
  chicagoMinute(geminids, december),
  chicagoMinute(perseids, peak),
  chicagoMinute(perseids, morning),
])
