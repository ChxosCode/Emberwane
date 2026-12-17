import { expect, it } from 'vitest'
import { createFlight } from '../simulation/flights/model'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { createEntryView } from './entries'
import { exampleEntry, examples, featuredMeteor, type FeaturedMeteor } from './examples'
import { createOpeningHints } from './openingHints'

function fixture(id: FeaturedMeteor['id'] | null) {
  const key = id ?? 'watch'
  const { observation, seed, shower, view } = examples[key]
  const { site, epochUtcMs: start } = observation
  const minute = createEntryView(site, start, seed, true, shower)(start, 0, 0)
  const event = featuredMeteor(id, createFlight(exampleEntry(minute.timeline, key)!, shower))!
  return { event, view, start, clear: event.endMs + LIGHT_HISTORY_MS + 250 }
}

it.each([null, 'watch', 'watchPerseids', 'moonlit'] as const)(
  'times the %s introduction and actions against the actual light and wake',
  (id) => {
    const { event, view, start, clear } = fixture(id)
    const hints = createOpeningHints()
    const at = (time: number) => hints.sample(event, time, view)
    expect(at(start)).toBe('introduction')
    expect(at(start + 4999)).toBe('introduction')
    expect(at(start + 5000)).toBeNull()
    expect(at(event.onsetMs)).toBeNull()
    expect(at(event.peakMs)).toBeNull()
    expect(at(clear - 1)).toBeNull()
    expect(at(clear)).toBe('actions')
    expect(at(clear + 7999)).toBe('actions')
    expect(at(clear + 8000)).toBe(id ? null : 'camera')
    expect(at(clear + 12000)).toBeNull()
    expect(at(start)).toBeNull()
    expect(at(clear)).toBeNull()
    hints.replay(event)
    expect(at(event.onsetMs - 3000)).toBeNull()
    expect(at(clear)).toBe('actions')
    expect(at(clear + 8000)).toBeNull()
  },
)

it('remembers navigation, rewind and dismissal separately for each visit to the same sky', () => {
  const hints = createOpeningHints()
  const { event, view, start, clear } = fixture(null)
  expect(hints.sample(event, start + 500, { ...view, fov: 30 })).toBeNull()
  expect(hints.sample(event, start + 1000, view)).toBeNull()
  expect(hints.sample(event, clear, view)).toBe('actions')
  expect(hints.sample(event, clear + 8000, view)).toBeNull()
  hints.dismiss(event)
  const next = fixture('watch').event
  expect(hints.sample(next, start + 200, view)).toBe('introduction')
  expect(hints.sample(next, start, view)).toBeNull()
  expect(hints.sample(next, start + 500, view)).toBeNull()
  expect(hints.sample(next, clear, view)).toBe('actions')
  hints.replay(event)
  expect(hints.sample(event, clear, view)).toBeNull()
})
