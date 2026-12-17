import { differences, incident, probe, refine, transitionMg, type Model } from './perseidNumerics'

const speeds = [55.9, 60, 63.7]
const masses = [0.022, 0.2, 1, 65, 1000, 1e6]
function sweep(model: Model, density: number, angles: number[]) {
  const counts = { exit: 0, 'mass-limit': 0, 'speed-limit': 0, ground: 0 }
  const max = {
    peakM: 0,
    peakMs: 0,
    peakMag: 0,
    energyFraction: 0,
    workError: 0,
    heatError: 0,
    invariant: 0,
    steps: 0,
  }
  for (const angle of angles)
    for (const speed of speeds)
      for (const mass of masses) {
        const { original, worst } = refine(incident(mass, speed, angle), model, density)
        counts[original.termination]++
        const row = { ...original, ...worst }
        for (const key of Object.keys(max) as (keyof typeof max)[])
          max[key] = Math.max(max[key], row[key])
      }
  return {
    model,
    density,
    ...counts,
    ...Object.fromEntries(Object.entries(max).map(([k, v]) => [k, +v.toPrecision(5)])),
  }
}

console.log('Perseid reference and stress sweeps. Maxima versus 1 ms at 0.5 and 0.25 ms.')
const results = []
for (const model of ['classical', 'thermal', 'two-zone'] as const)
  for (const density of [2000, 365, 100, 8000]) {
    results.push(sweep(model, density, [2, 5, 15, 50, 90]))
    console.log(model, density, 'passed')
  }
console.table(results)

console.log('Classical transition in initial mg at 2.5 km/s, 10⁻¹² kg')
console.table(
  speeds.map((speed) => {
    const critical = transitionMg(speed)
    const near = (factor: number) =>
      refine(incident(critical * factor, speed, 90), 'classical').original.termination
    const below = near(0.9999),
      above = near(1.0001)
    if (below !== 'mass-limit' || above !== 'speed-limit')
      throw new Error('Incorrect stop at ' + speed)
    return { speed, critical, below, above }
  }),
)

console.log('Cutoff sensitivity at 60 km/s, 50°, 2,000 kg/m³. Change one cutoff per run.')
const rows = []
for (const model of ['classical', 'thermal'] as const) {
  for (const mg of [0.01, 0.022, 65, 1e6]) {
    const ray = incident(mg, 60, 50)
    const base = probe(ray, model, 2000)
    const varied = base.termination === 'mass-limit' ? { minMassKg: 1e-13 } : { minSpeedMS: 2000 }
    const refined = probe(ray, model, 2000, varied)
    rows.push({
      model,
      mg,
      stop: base.termination,
      residualFraction: base.residualFraction,
      extraMs: 1e3 * (refined.final.elapsedS - base.final.elapsedS),
      ...differences(base, refined),
    })
  }
}
console.table(rows)
