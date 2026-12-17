import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { quantile } from '../../src/simulation/physics/sensitivity'
import { population, sensitivity } from './physical'
import { camoComparison, gmnGroups } from './physicalComparisons'

const [flag, ...extra] = process.argv.slice(2)
if (extra.length || (flag && flag !== '--verify' && flag !== '--write'))
  throw new Error('Use --write, --verify, or no flag')
const populationData = population()
const groups = gmnGroups()
const comparisonModels = ['classical', 'thermal', 'porous']
const report = {
  scope: 'PER arrival v1 and empirical calibration v1 · tooling only',
  units: 'Densities in kg/m³. Summary vectors are [n, p10, p50, p90] or [0] if unavailable.',
  population: populationData,
  sensitivity: sensitivity(),
  comparisonModels,
  gmn: groups,
  camo: { source: 'https://arxiv.org/html/2312.00897v2', table: 13, events: camoComparison() },
}
const path = 'docs/perseids/physical-results.json'
const text =
  JSON.stringify(
    report,
    (_, value) => {
      if (typeof value !== 'number') return value
      if (!Number.isFinite(value)) throw new Error('Nonfinite study result')
      return Number(value.toPrecision(7))
    },
    2,
  ) + '\n'
if (flag === '--write') writeFileSync(path, text)
if (
  flag === '--verify' &&
  !isDeepStrictEqual(JSON.parse(text), JSON.parse(readFileSync(path, 'utf8')))
)
  throw new Error('Perseid material study differs from ' + path)

console.log('Chicago 2026-08-13 08:00 UTC · 150 km · seeds 1–100 × one minute · optical +6.5')
console.table(
  Object.entries(populationData.all).map(([model, r]) => ({
    model,
    reached: r.reached,
    clipped: r.clipped,
    ...Object.fromEntries(
      Object.entries(r.absolute).map(([key, v]) => [key, v[2]?.toPrecision(5)]),
    ),
  })),
)
console.log('Unweighted median of conditional peak-height differences (km) across GMN groups')
console.table(
  comparisonModels.map((model, i) => ({
    model,
    ...Object.fromEntries(
      [2022, 2023, 2024, 2025].map((y) => [
        y,
        quantile(groups.filter((g) => g.year === y).map((g) => g.peakDeltaKm[i]!)).toFixed(3),
      ]),
    ),
  })),
)
if (flag) console.log(flag === '--write' ? 'Wrote' : 'Verified', path)
