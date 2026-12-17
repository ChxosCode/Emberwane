import { createFlightView } from '../../observer/flights'
import { geminidShower } from '../showers'
import { perseidWindows } from '../showers/perseidBench'
import { perseidDefinition } from '../showers/perseidDefinition'
import { integrateFlight, LIGHT_HISTORY_MS } from './exposure'
import { createFlightQuery } from './region'
import { defaultConditions } from '../visibility/environment'

const seed = 837294
type Window = (typeof perseidWindows)[number]

function sampleRun(label: string, rate: number, stepCount: number, window?: Window) {
  const start = window?.start ?? Date.UTC(2026, 11, 14, 8)
  const site = window?.site ?? { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
  const shower = window ? perseidDefinition : geminidShower
  const view = createFlightView(site, seed, shower)
  const samples: number[] = []
  let vertices = 0
  let candidates = 0
  const write = () => {
    vertices++
  }
  for (let i = 0; i < stepCount; i++) {
    const at = start + (rate * i * 1000) / 60
    const before = performance.now()
    const { observer, flights } = view.sample(at, shower.defaults.minimumMg, false)
    for (const flight of flights)
      integrateFlight(flight, observer, at, write, defaultConditions.extinction)
    samples.push(performance.now() - before)
    candidates += flights.length
  }
  const coldMs = samples.shift()!
  samples.sort((a, b) => a - b)
  const percentile = (p: number) => samples[Math.floor(p * samples.length)]!.toFixed(3)
  return {
    label,
    stepCount,
    coldMs: coldMs.toFixed(3),
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
    verticesPerFrame: Math.round(vertices / stepCount),
    ...(window && { candidatesPerFrame: (candidates / stepCount).toFixed(2) }),
  }
}

console.table([
  sampleRun('Chicago · 1×', 1, 2400),
  sampleRun('Chicago · 60×', 60, 360),
  sampleRun('Chicago · 600×', 600, 120),
  sampleRun('Chicago · 3600×', 3600, 60),
])

console.log('Perseids · Aug 13 UTC · seed', seed, '· 60 Hz playback including light integration')
console.table(
  perseidWindows.flatMap((w) => [
    sampleRun(w.label + ' · 1×', 1, 2400, w),
    sampleRun(w.label + ' · 60×', 60, 360, w),
    sampleRun(w.label + ' · 600×', 600, 120, w),
    sampleRun(w.label + ' · 3600×', 3600, 60, w),
  ]),
)

// Isolate retrieval from integration. A repeat reuses the cached objects.
// Two widely separated seeks displace all eight PER history blocks.
function seeks({ site, start, label }: Window) {
  const cold: number[] = [],
    repeat: number[] = [],
    jumps: number[] = [],
    rewind: number[] = []
  const sixHours = 6 * 3_600_000
  for (let i = 0; i < 9; i++) {
    const query = createFlightQuery(site, seed, perseidDefinition)
    const timed = (t: number, samples: number[]) => {
      const before = performance.now()
      const flights = query(t - LIGHT_HISTORY_MS, t)
      samples.push(performance.now() - before)
      return flights
    }
    const t = start + i * 10_000
    const first = timed(t, cold)
    const cached = timed(t, repeat)
    if (first.length !== cached.length || first.some((f, j) => f !== cached[j]))
      throw new Error('Unexpected cache miss on repeat at ' + t)
    timed(t + sixHours, jumps)
    timed(t - sixHours, jumps)
    if (JSON.stringify(timed(t, rewind)) !== JSON.stringify(first))
      throw new Error('Perseid flights changed on replay at ' + t)
  }
  const median = (times: number[]) =>
    times.sort((a, b) => a - b)[Math.floor(times.length / 2)]!.toFixed(4)
  return {
    label,
    coldMs: median(cold),
    repeatMs: median(repeat),
    seekMs: median(jumps),
    replayMs: median(rewind),
  }
}

console.log('Perseids · median retrieval time over nine starts, jumps to ±6 h and return')
console.table(perseidWindows.map(seeks))
