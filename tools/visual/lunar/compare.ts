// Compare a local numeric reference on its native dynamical time scale.
// The viewer never fetches a catalog and no reference table ships with it.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { NextLunarEclipse, SearchLunarEclipse } from 'astronomy-engine'
import { J2000_NOON_UTC_MS, MS_PER_DAY } from '../../../src/astronomy/time.ts'
import { eventsInYear } from './catalog.ts'
import { eclipseAt, eventForActive, ttAt } from './geometry.ts'
import { parseReference, type Reference } from './parseReference.ts'

const files = process.argv.slice(2)
if (files.length !== 1 && files.length !== 3)
  throw new Error(
    'Pass a JSON file of [peak TD ms, N/P/T, penumbral, partial, total durations in minutes] rows, or the three saved NASA LEcat5 HTML pages (1801–1900, 1901–2000, 2001–2100).',
  )
const read = (path: string) => readFileSync(path, 'utf8')
const rows: Reference[] =
  files.length === 1
    ? JSON.parse(read(files[0]!))
    : files.flatMap((path) => parseReference(read(path))).sort((a, b) => a[0] - b[0])
assert.equal(rows.length, 459, 'Expected 459 reference eclipses between 1900 and 2100')
for (const r of rows)
  assert(
    Array.isArray(r) &&
      r.length === 5 &&
      ['N', 'P', 'T'].includes(r[1]) &&
      [r[0], ...r.slice(2)].every(Number.isFinite),
  )

// A missing phase counts as a classification difference. Only compare
// durations for a phase that appears in both prediction and reference.
function compare(label: string, predictions: Reference[]) {
  assert.equal(predictions.length, rows.length)
  const sections = ['peakSeconds', 'penumbralMinutes', 'partialMinutes', 'totalMinutes']
  const errors = sections.map(() => [] as { id: string; error: number }[])
  const differences: string[] = []
  for (const [index, [peak, kind, ...durations]] of predictions.entries()) {
    const [td, classification, ...phases] = rows[index]!
    const id = new Date(td).toISOString().slice(0, 10)
    assert(Math.abs(peak - td) < MS_PER_DAY, 'Check reference order at ' + id)
    if (kind !== classification) differences.push(id)
    errors[0]!.push({ id, error: Math.abs(peak - td) / 1000 })
    durations.forEach((value, i) => {
      const expected = phases[i]!
      if (value > 0 && expected > 0) errors[i + 1]!.push({ id, error: Math.abs(value - expected) })
    })
  }
  console.log(label)
  for (const [i, items] of errors.entries()) {
    const sorted = items.sort((a, b) => a.error - b.error)
    const percentile = (p: number) => +sorted[Math.floor(p * (sorted.length - 1))]!.error.toFixed(3)
    console.log(sections[i], {
      count: items.length,
      median: percentile(0.5),
      p95: percentile(0.95),
      max: percentile(1),
      worst: sorted.at(-1)!.id,
    })
  }
  console.log('Different classifications:', differences)
  return { differences, peaks: errors[0]! }
}
const minutes = (a: number | null, b: number | null) =>
  a === null || b === null ? 0 : (b - a) / 60000
const type = { penumbral: 'N', partial: 'P', total: 'T' }
const events = Array.from({ length: 201 }, (_, i) => eventsInYear(1900 + i)).flat()
// The app gets no date hint. Check both ends in separate passes so the
// single-event cache never supplies the second answer for the same event.
for (const e of events) assert.deepEqual(eventForActive(eclipseAt(e.p1)), e)
for (const e of events) assert.deepEqual(eventForActive(eclipseAt(e.p4 - 1)), e)
const current = compare(
  'Shared eclipse model',
  events.map((e) => [
    ttAt(e.peak),
    type[e.kind],
    minutes(e.p1, e.p4),
    minutes(e.u1, e.u4),
    minutes(e.u2, e.u3),
  ]),
)

// An independent enumeration avoids substituting the study's contacts
// or time conversions into the library baseline.
const original: Reference[] = []
for (
  let e = SearchLunarEclipse(new Date(Date.UTC(1900, 0, 1)));
  e.peak.date.getUTCFullYear() <= 2100;
  e = NextLunarEclipse(e.peak)
) {
  original.push([
    J2000_NOON_UTC_MS + e.peak.tt * MS_PER_DAY,
    e.kind === 'penumbral' ? 'N' : e.kind === 'partial' ? 'P' : 'T',
    2 * e.sd_penum,
    2 * e.sd_partial,
    2 * e.sd_total,
  ])
}
compare('Astronomy Engine', original)
assert.equal(current.differences.length, 0)
assert(current.peaks.every((r) => r.error < 30))
