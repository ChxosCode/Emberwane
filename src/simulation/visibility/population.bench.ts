// Offline numerical population comparison. See docs/population.md.
import { materialOptions } from '../materials/benchOptions'
import type { ObserverSite } from '../../astronomy/earth'
import { enuToHorizontal, rotate } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { meanStream } from '../arrivals/kinematics'
import { geminidShower } from '../showers'
import { perseidNumericalDefinition } from '../showers/perseidNumerical'
import { perseidMorning, perseidWindows } from '../showers/perseidBench'
import { structureLabels, type Structure } from '../fragmentation/settings'
import { createNumericalRegion } from '../flights/numericalRegion'
import { createFlightQuery } from '../flights/region'
import { defaultConditions, environment, type Conditions } from './environment'
import { comparePopulation, estimate, skyModels } from './population'

function option(name: string, fallback: number) {
  const flag = process.argv.find((arg) => arg.startsWith('--' + name + '='))
  if (flag === undefined) return fallback
  const value = Number(flag.slice(name.length + 3))
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error('Expected positive integer ' + name)
  return value
}

const { profile, realization, key } = materialOptions(process.argv.slice(2))
const structure = (process.argv
  .find((a) => a.startsWith('--structure='))
  ?.slice('--structure='.length) ?? 'intact') as Structure
if (!Object.hasOwn(structureLabels, structure)) throw new RangeError('Unknown structure')
console.log('Material', key, 'draw', realization, 'Breakup', structureLabels[structure])
const survey = process.argv.includes('--survey')
const seconds = option('seconds', 60)
const seeds = option('seeds', survey ? 2 : 1)
const seed = 837294
const per = process.argv.includes('--perseids')
const shower = per ? perseidNumericalDefinition : geminidShower
const primary = shower.populations.find((p) => p.id === shower.primaryPopulationId)!
const start = per ? perseidMorning.start : Date.UTC(2026, 11, 14, 8)
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const auto = { auto: {} }
const manual = { 'LM 6.5': { limit: 6.5 } }

function sum(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0)
}

function distribution(xs: (number | null)[]) {
  const sorted = xs.filter((x) => x !== null).sort((a, b) => a - b)
  if (!sorted.length) return '—'
  return [0.1, 0.5, 0.9]
    .map((p) => {
      const i = p * (sorted.length - 1)
      const a = sorted[Math.floor(i)]!
      const b = sorted[Math.ceil(i)]!
      return Number((a + (i - Math.floor(i)) * (b - a)).toPrecision(4))
    })
    .join(' / ')
}

function rate(expected: number[]) {
  const { mean, se } = estimate(expected.map((n) => (n * 3600) / seconds))
  return mean.toFixed(2) + (se === null ? '' : ' ± ' + se.toFixed(2))
}

function study(
  name: string,
  site: ObserverSite,
  epochUtcMs: number,
  variants: Record<string, Partial<Conditions>>,
) {
  const end = epochUtcMs + seconds * 1000
  const conditions = Object.values(variants).map((c) => ({ ...defaultConditions, ...c }))
  const sky = observeAt({ site, epochUtcMs }, seconds / 2, shower)
  const source = meanStream(primary.motion, sky.solarLongitudeJ2000Deg).radiant
  const radiant = enuToHorizontal(rotate(source, sky.eciToEnu))
  console.log(
    '\n',
    name,
    new Date(epochUtcMs).toISOString(),
    'radiant',
    radiant.altitudeDeg.toFixed(1) + '°',
    'Sun',
    sky.sun.altitudeDeg.toFixed(1) + '°',
  )
  const runs = Array.from({ length: seeds }, (_, i) => {
    const entries = createNumericalRegion(
      site,
      seed + i,
      profile,
      realization,
      structure,
      shower,
    )(epochUtcMs, end)
    const flights = createFlightQuery(site, seed + i, shower)(epochUtcMs, end)
    console.log('Seed', seed + i, '•', entries.length, 'numerical inputs per model')
    return comparePopulation(
      site,
      epochUtcMs,
      end,
      conditions,
      entries,
      flights,
      profile,
      realization,
      structure,
      shower,
    )
  })
  const arrivals = runs.flatMap((r) => r.arrivals)
  console.log(
    'Crossings above horizon',
    arrivals.length,
    per ? '• below 0.2 mg' : '• below 5.7 mg',
    arrivals.filter((e) => e.massMg < (per ? 0.2 : 5.7)).length,
    '• mass mg',
    distribution(arrivals.map((e) => e.massMg)),
    '• angle °',
    distribution(arrivals.map((e) => e.angleDeg)),
  )
  const metrics = [
    'peakKm',
    'peakMag',
    'fwhmMs',
    'entryToEndS',
    'startKm',
    'stopKm',
    'brightMs',
    'opticalJ',
    'finalMg',
    'finalKmS',
  ] as const
  const samples = skyModels.map((model) => runs.flatMap((r) => r.results[model].samples))
  console.table(
    metrics.map((metric) => ({
      'P10 / P50 / P90': metric,
      ...Object.fromEntries(
        skyModels.map((model, i) => [model, distribution(samples[i]!.map((s) => s[metric]))]),
      ),
    })),
  )
  console.table(
    skyModels.map((model, i) => {
      const rows = runs.map((r) => r.results[model])
      const flights = samples[i]!
      return {
        model,
        flights: flights.length,
        exits: model === 'empirical' ? '—' : flights.filter((f) => f.exit).length,
        'M ≤ −4': flights.filter((f) => f.peakMag !== null && f.peakMag <= -4).length,
        'Δpeak ms': distribution(rows.flatMap((r) => r.delays)),
        Δmag: distribution(rows.flatMap((r) => r.magnitudeChanges)),
        'minute shifts': sum(rows.map((r) => r.minuteChanges)),
        'shared / gained / lost':
          model === 'empirical'
            ? '—'
            : [
                sum(rows.map((r) => r.shared)),
                sum(rows.map((r) => r.gained)),
                sum(rows.map((r) => r.lost)),
              ].join(' / '),
      }
    }),
  )

  console.log('Report by intrinsic peak • counts pooled • rates per hour ± SE when replicated')
  console.table(
    Object.keys(variants).flatMap((condition, j) =>
      skyModels.map((model) => {
        const rows = runs.map((r) => r.results[model].reports[j]!)
        const expected = rows.map((r) => r.expected)
        const total = sum(expected)
        const at2 = sum(rows.map((r) => r.at2))
        return {
          condition,
          model,
          LM: environment(sky, conditions[j]!).zenith.limit.toFixed(2),
          candidates: sum(rows.map((r) => r.candidates)),
          seen: sum(rows.map((r) => r.seen)),
          expected: total.toFixed(3),
          'seen/h': rate(rows.map((r) => r.seen)),
          'expected/h': rate(expected),
          'paired Δ/h':
            model === 'empirical'
              ? '—'
              : rate(expected.map((n, i) => n - runs[i]!.results.empirical.reports[j]!.expected)),
          r: at2 ? (sum(rows.map((r) => r.at3)) / at2).toFixed(2) : '—',
          'mag % (<0, 0–2, 2–4, ≥4)': total
            ? [0, 1, 2, 3]
                .map((k) => ((100 * sum(rows.map((r) => r.bins[k]!))) / total).toFixed(1))
                .join(' / ')
            : '—',
        }
      }),
    ),
  )
}

console.log(shower.name, '•', seeds, 'seed(s) ×', seconds, 'seconds per site • level horizon')
study('Chicago', chicago, start, {
  ...auto,
  ...manual,
  haze: { extinction: 0.5 },
  city: { skyMag: 17 },
})
if (survey && per) {
  for (const window of perseidWindows) {
    if (window !== perseidMorning) study(window.label, window.site, window.start, manual)
  }
} else if (survey) {
  const zenith = { latitudeDeg: 32.256, longitudeDeg: -96.653, elevationM: 180 }
  const peak = start + 30 * 60000 - 500 * seconds
  study('Overhead', zenith, peak, manual)
  study('30° radiant', { ...zenith, latitudeDeg: -27.744 }, peak, manual)
  study('Near horizon', { latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 }, start, auto)
  study('Moon', chicago, Date.UTC(2024, 11, 14, 8), { ...auto, 'Moon off': { moonlight: false } })
  study('Twilight', chicago, start + 4 * 3600000, auto)
  study('Day', chicago, start + 8 * 3600000, auto)
}
