import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { BLOCK_MS } from '../arrivals'
import { referenceLimits } from '../physics/propagate'
import { geminidShower, perseidShower } from '../showers'
import { testEpoch, testShower, testSite } from '../showers/fixture'
import { createNumericalRegion } from './numericalRegion'
import { createNumericalSky } from './numericalSky'

const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const early = Date.UTC(2026, 7, 13, 2)

function finish<T>(query: Generator<number, T>) {
  let result = query.next()
  while (!result.done) result = query.next()
  return result.value
}

it('yields before the first cold report or exposure solve and permits immediate cancellation', () => {
  const sky = createNumericalSky(
    chicago,
    837294,
    'classical',
    undefined,
    'reference',
    0,
    'intact',
    perseidShower,
  )
  const window = { startMs: early, endMs: early + 60000, minimumMg: 0.2 }
  const report = sky.peaks(window, () => {})
  const page = sky.exposure({ ...window, endMs: early + 1000 })
  for (let i = 0; i < 5; i++) {
    expect(report.next()).toEqual({ value: 0, done: false })
    expect(page.next()).toEqual({ value: 0, done: false })
  }
  report.return()
  expect(sky.stats().solves).toBe(0)
  const result = finish(page)
  expect(result.ids.length).toBeGreaterThan(0)
  expect(finish(sky.exposure({ ...window, endMs: early + 1000 }, new Set(result.ids)))).toEqual({
    ...result,
    traces: [],
  })
}, 15000)

// SHA-256 over newline-delimited candidate IDs from the synchronous A.3
// queries at 29191c8, including their exact order across populations.
it.each([
  [
    geminidShower,
    chicago,
    Date.UTC(2026, 11, 14, 8),
    'd8c037351fa04f202162e4c0c658aa9f52817872a1946e358ab705c34f261e43',
  ],
  [
    perseidShower,
    chicago,
    early,
    '2816e1adf99342a05f714723829c401c20c36a435b33b933e7c1485a13ee44be',
  ],
  [
    testShower,
    testSite,
    testEpoch,
    '622323b2482a179c99e1b0514125636fbb1a18d7af8af978bc1fd9f76e69b9cd',
  ],
] as const)(
  'interleaved discovery retains the ordered %s query after cancellation',
  (shower, site, from, expected) => {
    const query = createNumericalRegion(site, 837294, 'population', 0, 'population', shower)
    const pending = query.steps(from, from + 1000)
    const canceled = query.steps(from, from + 1000, true)
    // More checkpoints than inter-block boundaries ensures dense blocks
    // yield internally, even when only one population is being sampled.
    const boundaries = (referenceLimits.maxTimeS * 1000) / BLOCK_MS
    for (let i = 0; i <= boundaries; i++) {
      expect(pending.next().done).toBe(false)
      expect(canceled.next().done).toBe(false)
    }
    canceled.return([])
    // Complete an overlapping page before resuming the original query.
    const exposure = query(from - 180, from + 1000, true)
    const entries = finish(pending)
    expect(
      createHash('sha256')
        .update(entries.map((e) => e.id).join('\n'))
        .digest('hex'),
    ).toBe(expected)
    expect(query(from, from + 1000)).toEqual(entries)
    expect(finish(query.steps(from - 180, from + 1000, true))).toEqual(exposure)
  },
  15000,
)
