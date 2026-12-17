// Compare the cost of generating selected flights with querying cached
// solutions. This excludes browser workers, Vue updates, GPU work and drawing.
import { createArrivals, entryRegion, type Entry } from '../arrivals'
import {
  empiricalSolution,
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
} from './index'

const start = Date.UTC(2026, 11, 14, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const entries = createArrivals(837294).between(start, start + 120000, entryRegion(site, 150))

function measure(entry: Entry) {
  const before = performance.now()
  const empirical = empiricalSolution(entry)
  if (!empirical) throw new Error('Expected the local empirical pulse')
  const a = solveTrace(entry, 'classical'),
    b = solveTrace(entry, 'thermal')
  const thermal = numericalSolution(b)
  const solutions = [empirical, numericalSolution(a), thermal]
  const prepared = performance.now()
  let total = 0
  for (const solution of solutions) {
    for (let i = 0; i < 1500; i++) {
      const t = entry.utcMs + (solution.endMs - entry.utcMs) * (i / 1500)
      total += solution.sample(t)!.speedKmS
    }
  }
  const plotted = performance.now()
  // Repeat to time these much smaller queries with sufficient resolution.
  const repeats = 100
  for (let n = 0; n < repeats; n++) {
    for (let i = 0; i < 180; i++) total += thermal.sampleMotion(thermal.peakMs - i)!.intensity
  }
  const done = performance.now()
  if (!Number.isFinite(total)) throw new Error('Invalid sample during replay')
  const compactA = solveMotion(entry, 'classical')
  const classicalSky = motionSolution(compactA)
  const middle = performance.now()
  const compactB = solveMotion(entry, 'thermal')
  const thermalSky = motionSolution(compactB)
  const complete = performance.now()
  if (classicalSky.peakMs !== solutions[1]!.peakMs || thermalSky.peakMs !== thermal.peakMs)
    throw new Error('Peak changed on opening the inspector')
  return {
    'Prepare 3 models (ms)': prepared - before,
    '2 numerical buffers (KiB)': (a.knots.byteLength + b.knots.byteLength) / 1024,
    '3 × 1500 graph samples (ms)': plotted - prepared,
    '180 motion samples (ms)': (done - plotted) / repeats,
    'Classical sky preparation (ms)': middle - done,
    'Thermal sky preparation (ms)': complete - middle,
    'Classical sky buffer (KiB)': compactA.knots.byteLength / 1024,
    'Thermal sky buffer (KiB)': compactB.knots.byteLength / 1024,
  }
}

entries.forEach(measure)
const rows = entries.map(measure)
console.log('Chicago ·', entries.length, 'local arrivals, first 2 minutes · CPU only')
console.table(
  (Object.keys(rows[0]!) as (keyof (typeof rows)[number])[]).map((metric) => {
    const values = rows.map((r) => r[metric]).sort((a, b) => a - b)
    const mid = Math.floor(values.length / 2)
    const median = (values[mid]! + values[Math.floor((values.length - 1) / 2)]!) / 2
    return {
      metric,
      median: median.toFixed(3),
      p95: values[Math.ceil(values.length * 0.95) - 1]!.toFixed(3),
      max: values.at(-1)!.toFixed(3),
    }
  }),
)
