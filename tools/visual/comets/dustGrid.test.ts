import { expect, it } from 'vitest'
import { cometCatalog } from '../../../src/astronomy/comets/catalog'
import { dustInterval } from '../../../src/astronomy/comets/dustGrid'

it.each(cometCatalog)(
  '$name has contiguous intervals and reversible prefetch at every cadence change',
  (a) => {
    const last = a.untilUtcMs - 1
    expect(dustInterval(a.id, a.startUtcMs - 1)).toBeNull()
    expect(dustInterval(a.id, a.untilUtcMs)).toBeNull()
    expect(dustInterval(a.id, NaN)).toBeNull()
    let pair = dustInterval(a.id, a.startUtcMs)!
    expect(pair.previous).toBeNull()
    expect(pair.before).toBe(a.startUtcMs)
    while (pair.next !== null) {
      expect(pair.after).toBeGreaterThan(pair.before)
      expect(pair.mix).toBe(0)
      const successor = dustInterval(a.id, pair.after)!
      expect(successor.previous).toBe(pair.before)
      expect(successor.before).toBe(pair.after)
      expect(successor.after).toBe(pair.next)
      pair = successor
    }
    expect(pair.after).toBe(last)
    expect(dustInterval(a.id, last)?.mix).toBe(1)
  },
)

it('samples the McNaught fan hourly and retains the exact cursor between knots', () => {
  const before = Date.parse('2007-01-18T19:00Z')
  const interval = dustInterval('mcnaught', before + 2_000_123.75)!
  expect(interval.before).toBe(before)
  expect(interval.intervalHours).toBe(1)
  expect(interval.mix).toBe(2_000_123.75 / 3_600_000)
  expect(dustInterval('hale-bopp', Date.parse('1997-04-01'))?.intervalHours).toBe(3)
  expect(dustInterval('hale-bopp', Date.parse('1997-01-01'))?.intervalHours).toBe(12)
})
