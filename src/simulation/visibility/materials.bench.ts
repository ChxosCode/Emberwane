import { materialProfiles, type MaterialProfileId } from '../materials'
import { geminidShower } from '../showers'
import { perseidNumericalDefinition } from '../showers/perseidNumerical'
import { perseidMorning, perseidWindows } from '../showers/perseidBench'
import { estimate } from './population'
import { observeMaterial, pairCrossings, ranges } from './materialStudy'

const args = process.argv.slice(2)
function count(name: string, fallback: number, max: number) {
  const flag = args.find((s) => s.startsWith('--' + name + '='))
  if (!flag) return fallback
  const value = Number(flag.slice(name.length + 3))
  if (!Number.isInteger(value) || value < 1 || value > max)
    throw new RangeError('Use 1–' + max + ' for ' + name)
  return value
}
const seconds = count('seconds', 10, 3600)
const seeds = count('seeds', 1, 256)
const draws = count('draws', 2, 256)
const model = args.includes('--classical') ? 'classical' : 'thermal'
const per = args.includes('--perseids')
const shower = per ? perseidNumericalDefinition : geminidShower
const sites = [
  { name: 'Chicago', latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
  { name: 'Upper radiant', latitudeDeg: 32.256, longitudeDeg: -96.653, elevationM: 180 },
  { name: 'Low radiant', latitudeDeg: 0, longitudeDeg: -2, elevationM: 10 },
]
function spread(values: (number | null)[], places: number) {
  const xs = values.filter((v) => v !== null).sort((a, b) => a - b)
  if (!xs.length) return '—'
  return [0.1, 0.5, 0.9]
    .map((p) => {
      const x = p * (xs.length - 1),
        i = Math.floor(x),
        a = xs[i]!,
        b = xs[Math.ceil(x)]!
      return (a + (b - a) * (x - i)).toFixed(places)
    })
    .join(' / ')
}
const mean = (values: number[]) => estimate(values).mean
const sd = (values: number[]) =>
  values.length > 1 ? estimate(values).se! * Math.sqrt(values.length) : null
function run(site: (typeof sites)[number], startMs: number) {
  console.log(
    shower.name,
    site.name,
    model,
    new Date(startMs).toISOString(),
    seconds + ' s, level horizon, seeds 837294 onwards',
  )
  const all = Array.from({ length: seeds }, (_, i) => {
    const w = {
      shower,
      site,
      startMs,
      endMs: startMs + seconds * 1000,
      seed: 837294 + i,
      model,
    } as const
    const ref = observeMaterial(w, 'reference')
    function summarize(trial: ReturnType<typeof observeMaterial>) {
      return {
        groups: trial.groups,
        diff: pairCrossings(ref.crossings, trial.crossings),
        expected: trial.expected,
        delta: trial.expected - ref.expected,
      }
    }
    const profiles = (profile: MaterialProfileId) =>
      Array.from({ length: draws }, (_, draw) => summarize(observeMaterial(w, profile, draw)))
    return {
      reference: [summarize(ref)],
      variable: profiles('variable'),
      mixture: profiles('mixture'),
    }
  })
  const report = [],
    physical = [],
    byMass = []
  for (const { id, name, families } of Object.values(materialProfiles)) {
    const records = all.flatMap((s) => s[id])
    const deltas = records.flatMap((r) => r.diff)
    const paired = estimate(all.map((s) => mean(s[id].map((d) => d.delta))))
    const within = all.map((s) => sd(s[id].map((d) => d.expected))).filter((x) => x !== null)
    report.push({
      name,
      drawsPerSeed: all[0]![id].length,
      candidates: mean(records.map((r) => r.groups.reduce((n, g) => n + g.candidates, 0))).toFixed(
        2,
      ),
      expected: mean(records.map((r) => r.expected)).toFixed(4),
      seen: mean(records.map((r) => r.groups.reduce((n, g) => n + g.seen, 0))).toFixed(2),
      'paired Δ': paired.mean.toFixed(4),
      'seed SE of Δ': paired.se?.toFixed(4) ?? '—',
      'material SD': within.length ? mean(within).toFixed(4) : '—',
    })
    for (const family of families) {
      const subset = deltas.filter((d) => d.family === family.id)
      physical.push({
        profile: id,
        family: family.id,
        n: subset.length,
        'kg/m³': spread(
          subset.map((d) => d.density),
          0,
        ),
        Δkm: spread(
          subset.map((d) => d.heightKm),
          2,
        ),
        Δms: spread(
          subset.map((d) => d.delayMs),
          1,
        ),
        Δmag: spread(
          subset.map((d) => d.mag),
          4,
        ),
        'Δwidth ms': spread(
          subset.map((d) => d.widthMs),
          2,
        ),
        widthPairs: subset.filter((d) => d.widthMs !== null).length,
        gained: subset.filter((d) => d.gained).length,
        lost: subset.filter((d) => d.lost).length,
        minuteMoves: subset.filter((d) => d.minuteChanged).length,
      })
    }
    for (const [i, range] of ranges.entries()) {
      const group = records.map((r) => r.groups[i]!)
      byMass.push({
        profile: id,
        range,
        arrivals: mean(group.map((g) => g.arrivals)).toFixed(2),
        candidates: mean(group.map((g) => g.candidates)).toFixed(2),
        expected: mean(group.map((g) => g.expected)).toFixed(4),
      })
    }
  }
  console.log(
    'Matched crossings vs 3D reference · P10 / median / P90 · counts pooled across seeds and draws',
  )
  console.table(physical)
  console.log(
    'Reports by intrinsic peak · means per interval · SE across seeds after averaging draws · mean within-seed SD',
  )
  console.table(report)
  console.log('Coverage by comparison mass range · arrivals by crossing time, reports by peak time')
  console.table(byMass)
}
if (per) {
  for (const w of args.includes('--survey') ? perseidWindows : [perseidMorning])
    run({ ...w.site, name: w.label }, w.start)
} else {
  for (const site of sites.slice(0, args.includes('--survey') ? sites.length : 1))
    run(site, Date.UTC(2026, 11, 14, 8))
}
