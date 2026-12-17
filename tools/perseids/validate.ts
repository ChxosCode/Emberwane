import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import {
  checkProtocol,
  metrics,
  seededAudit,
  validateGeometry,
  type Observation,
} from './validation'
import rules from '../../docs/perseids/flight-protocol.json'
import sources from '../../docs/perseids/flight-sources.json'

const args = process.argv.slice(2)
const write = args[0] === '--write'
if (write) args.shift()
if (args.length !== 1 || args[0]!.startsWith('-'))
  throw new Error('Usage: npm run validate:perseids -- [--write] /path/to/archives')
const calibrationSha256 = checkProtocol()
const { source, rejected, rows } = JSON.parse(
  execFileSync('python3', ['-B', 'tools/perseids/holdout.py', args[0]!], {
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  }),
) as {
  source: (typeof sources.files)[number]
  rejected: Record<string, number>
  rows: Observation[]
}
if (source.year !== rules.validationYear || source.role !== 'validation' || rows.length === 0)
  throw new Error('Invalid holdout cohort')
const geometry = validateGeometry(rows)
const result = {
  source,
  rejected,
  calibrationSha256,
  protocol: rules,
  credit: 'Global Meteor Network, CC BY 4.0, filtered and summarized by Emberwane',
  metrics,
  quantiles: [0.1, 0.5, 0.9],
  geometry,
  seeded: seededAudit(),
}
const path = 'docs/perseids/flight-validation.json'
const text =
  JSON.stringify(
    result,
    (_, value) => {
      if (typeof value !== 'number') return value
      if (!Number.isFinite(value)) throw new Error('Invalid numeric result')
      return Number(value.toFixed(6))
    },
    2,
  ) + '\n'
if (write) writeFileSync(path, text)
else if (!isDeepStrictEqual(JSON.parse(readFileSync(path, 'utf8')), JSON.parse(text)))
  throw new Error('Validation report differs from the archived comparison')
console.table(
  geometry.bins.map(({ low, high, matched, medianErrors, pass }) => ({
    magnitude: low + ' to ' + high,
    matched,
    ...Object.fromEntries(
      metrics.map((key, i) => [
        i === 4 ? 'duration %' : key,
        ((medianErrors?.[i] ?? NaN) * (i === 4 ? 100 : 1)).toFixed(4),
      ]),
    ),
    pass,
  })),
)
console.log(write ? 'Wrote' : 'Verified', path, 'for', rows.length, 'held-out Perseids')
if (!geometry.pass) process.exitCode = 1
