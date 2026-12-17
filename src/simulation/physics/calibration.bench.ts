import { materialProfiles, profileKey } from '../materials'
import { leaveOneOut, materialTrials, summarizeMeteors } from './calibration'
import { development, reporting, formatTrial } from './sensitivity'

const args = process.argv.slice(2)
if (args.length > 1 || args.some((arg) => !/^--draws=\d+$/.test(arg)))
  throw new RangeError('Usage: npm run bench:calibration -- --draws=16')
const draws = args.length ? Number(args[0]!.slice('--draws='.length)) : 16

const profiles = ['reference', 'variable', 'mixture'] as const
console.log('Frozen Thermal profiles · GMN 0.7% · 1,210 W · coverage includes repeated draws')
for (const profile of profiles) console.log(materialProfiles[profile].name, profileKey(profile))
for (const [night, events] of [
  ['Development 22c13', development],
  ['Reporting 22c12', reporting],
] as const) {
  const cases = profiles.map((profile) => ({
    profile,
    events: events.map((e) => materialTrials(e, profile, draws)),
  }))
  const counts: Record<string, number> = {}
  for (const e of cases.find((row) => row.profile === 'mixture')!.events) {
    for (const [family, count] of Object.entries(e.families))
      counts[family] = (counts[family] ?? 0) + count
  }
  console.log(night, '· mixture draw counts', counts)
  console.log(
    night,
    '· per-event medians · 10th–90th percentiles of RMS magnitude over material draws',
  )
  console.table(
    cases.flatMap(({ profile, events }) =>
      events.map((e) => ({
        code: e.code,
        mg: e.massMg,
        profile,
        'kg/m³': e.density.toFixed(0),
        ...formatTrial(e.summary),
        'RMS p10–90': e.spread ? e.spread.low.toFixed(2) + '–' + e.spread.high.toFixed(2) : '—',
      })),
    ),
  )
  console.log(night, '· medians across events · all-draw RMS weights each event equally')
  console.table(
    cases.map(({ profile, events: sample }) => {
      const { summary, expectedRms } = summarizeMeteors(sample)
      const influence = events === development ? leaveOneOut(sample) : null
      return {
        profile,
        events: sample.length,
        drawsPerEvent: sample[0]!.draws,
        ...formatTrial(summary),
        'All-draw RMS mag': expectedRms?.toFixed(3) ?? '—',
        'Drop-one RMS mag': influence
          ? influence.low.toFixed(2) + '–' + influence.high.toFixed(2)
          : '—',
      }
    }),
  )
}
