import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Device } from './probe.ts'
import { summarized, validateReading, type Reading } from './metrics.ts'
import { continuous, pacing } from './qualification.ts'
import { pass, save, type Outcome } from '../record.ts'

interface Session {
  device: Device
  rows: Reading[]
}

function validateSession(session: Session) {
  const { device, rows } = session
  assert(device.width === 2560 && device.height === 1600 && device.dpr === 2)
  assert(device.renderer && rows.length)
  for (const row of rows) {
    validateReading(row)
    const { raw } = row
    assert(
      raw.unknown === 0 && raw.textures > 0 && raw.textureBytes > 0,
      'Unaccounted textures in ' + row.name,
    )
    assert(
      Number.isFinite(raw.start) && Number.isFinite(raw.end) && raw.catalog.every(Number.isFinite),
    )
    assert(Number.isInteger(row.workers) && row.workers >= 0)
  }
}

export function activeMinutes(id: 'AF02' | 'AF12', rows: Reading[]) {
  const minutes = id === 'AF02' ? 10 : 5
  assert.equal(rows.length, minutes + 1)
  rows.forEach((row, i) => {
    assert.equal(row.name, i < minutes ? 'P15 ' + id + ' minute ' + (i + 1) : 'P16 Settled ' + id)
    assert(row.raw.end - row.raw.start >= 59990, 'Truncated ' + row.name)
    validateReading(row)
  })
  // The visible clock is quantized to seconds. One boundary can pass between
  // the last live draw and the actual click. Require no movement once settled.
  const jump = Date.parse(rows[minutes]!.raw.utc!) - Date.parse(rows[minutes - 1]!.raw.endUtc!)
  assert(jump === 0 || jump === 1000, 'Changed sky while pausing')
  return continuous(rows.slice(0, minutes))
}

export function retention(rows: Reading[]): Outcome {
  assert.equal(rows.length, 80)
  const checkpoints: string[] = []
  const fields = ['Valley', 'Preview', 'Dismiss', 'Prairie']
  for (let i = 0; i < 20; i++) {
    const cycle = rows.slice(i * 4, i * 4 + 4)
    const returned = cycle[3]!
    const buffers = returned.name.match(/ buffers ([1-9]\d*)$/)?.[1]
    assert(buffers, 'Missing buffer measurement')
    for (const [j, row] of cycle.entries()) {
      assert.equal(row.name, fields[j] + ' ' + (i + 1) + (j === 3 ? ' buffers ' + buffers : ''))
      assert(row.raw.catalog.length, 'No sky drawn in ' + row.name)
    }
    const [valley, preview, closed] = cycle
    assert(
      preview!.workers > closed!.workers && closed!.workers === valley!.workers,
      'Preview worker not acquired or released',
    )
    if (i)
      checkpoints.push(
        [
          buffers,
          returned.workers,
          returned.raw.textures,
          returned.raw.textureBytes,
          returned.raw.bitmapBytes,
        ].join('/'),
      )
  }
  const states = [...new Set(checkpoints)]
  return {
    status: states.length === 1 ? 'pass' : 'review required',
    detail:
      'Prairie returns 2–20, GL buffers/workers/textures/texture bytes/bitmap bytes · ' +
      states.join(', '),
    data: checkpoints,
  }
}

export function overlaps(rows: Reading[]) {
  assert.equal(rows.length, 22)
  for (const [i, row] of rows.entries()) {
    assert.equal(
      row.name,
      i < 20 ? 'D02 overlap ' + (i + 1) : i === 20 ? 'D08 overlap 1' : 'After stress',
    )
    const { raw } = row
    assert(raw.catalog.length && raw.end - raw.start >= (i === 21 ? 2990 : 1540))
    if (i < 21) {
      assert(raw.sweeps.length, 'No meteor submissions in ' + row.name)
      assert.equal(raw.utc, '2026-12-14T08:01:27.000Z')
      assert(Date.parse(raw.endUtc!) >= Date.parse('2026-12-14T08:01:28.000Z'))
    }
  }
  return {
    twins: pacing(rows.slice(0, 20).map((r) => summarized(r).frames)),
    stress: pass(
      '32 simultaneous meteors · ' +
        summarized(rows[20]!).frames.perSecond.toFixed(2) +
        '/s, stress only',
    ),
    recovered: pacing([summarized(rows[21]!).frames]),
  }
}

export function assessM9(dir: string): Outcome {
  const read = (name: string): Session =>
    JSON.parse(readFileSync(join(dir, 'samples', name + '.json'), 'utf8'))
  const data = {
    standard: read('AF02'),
    storm: read('AF12'),
    switches: read('switches'),
    peaks: read('peaks'),
  }
  for (const session of Object.values(data)) {
    validateSession(session)
    assert.deepEqual(session.device, data.standard.device, 'Changed device')
  }
  const { renderer } = data.standard.device
  const signals: Record<string, Outcome> = {
    graphics: /swiftshader|llvmpipe|software/i.test(renderer)
      ? { status: 'review required', detail: renderer }
      : pass(renderer),
    standard: activeMinutes('AF02', data.standard.rows),
    storm: activeMinutes('AF12', data.storm.rows),
    retention: retention(data.switches.rows),
    ...overlaps(data.peaks.rows),
  }
  const review = Object.keys(signals).filter((k) => signals[k]!.status !== 'pass')
  const summary = Object.values(data).flatMap((s) => s.rows.map(summarized))
  save(dir, 'timing-data.json', JSON.stringify({ signals, summary }, null, 2) + '\n')
  save(
    dir,
    'm9.md',
    [
      '# M9 desktop observation',
      '',
      '1280 × 800 at DPR 2 with motion enabled. Counts measure browser submissions. A physical phone requires separate evidence. Each sustained run ends with a one-minute pause. The 32-event burst is a stress measurement.',
      '',
      '| Workload | Status | Result |',
      '| --- | --- | --- |',
      ...Object.entries(signals).map(
        ([key, v]) => '| ' + key + ' | ' + v.status + ' | ' + v.detail + ' |',
      ),
      '',
      '[Per-window measurements](timing-data.json) · [Three-engine light comparisons](combined.json) · [Raw samples](samples/)',
      '',
    ].join('\n'),
  )
  return {
    status: review.length ? 'review required' : 'pass',
    detail: review.length
      ? 'Review ' + review.join(', ')
      : '15 minutes active, two settled minutes, 20 pairs, 20 round trips and stress recovery',
    data: signals,
  }
}
