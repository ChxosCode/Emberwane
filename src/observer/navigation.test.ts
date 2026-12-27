import { expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { initialObservation } from './examples'
import {
  describeOrigin,
  destinations,
  exampleConfirmation,
  exitsFor,
  interruptedDestination,
  restoreRoute,
  returnsAtStudyCursor,
} from './navigation'

it('routes restoration from studies, the Flight shortcuts and an observation with layers off', () => {
  const { shower } = initialObservation('watchPerseids')
  const ui = {
    shower,
    inspecting: false,
    flightsEnabled: false,
    trainMode: false,
    recoveryMode: false,
  }
  const route = 'Sky → Meteors → Meteor activity → Restore last experiment'
  expect(restoreRoute(ui, false)).toBe(
    'Sky → Meteors → Turn on Perseid flights → Meteor activity → Restore last experiment',
  )
  expect(restoreRoute(ui, false, true)).toContain('Turn on Meteor flights')
  expect(restoreRoute(ui, true)).toBe(route)
  expect(restoreRoute({ ...ui, flightsEnabled: true }, false)).toBe(route)
  ui.inspecting = true
  expect(restoreRoute(ui, false)).toBe('Experiment → Physical → Restore last experiment')
  for (const key of ['trainMode', 'recoveryMode']) {
    expect(restoreRoute({ ...ui, [key]: true }, false)).toBe(
      'Back to flight → Experiment → Physical → Restore last experiment',
    )
  }
})

it('names the suspended sky using its displayed instant, including a day boundary', () => {
  const sky = initialObservation('watchPerseids')
  if (!sky.observation) throw Error('Expected a real sky')
  const origin = describeOrigin({ ...sky, rate: 10, utcMs: Date.UTC(2026, 7, 14, 0, 1, 2, 345) })
  expect(origin?.summary).toBe('Perseids · 14 Aug 2026 · 00:01:02 UTC · Resumes at 10×')
  expect(describeOrigin({ ...sky, flights: false, playing: false })?.summary).toBe(
    'Sky map · 13 Aug 2026 · 08:18:15 UTC · Paused',
  )
  expect(describeOrigin(null)).toBeNull()
})

it('distinguishes the current example, a direct demo and the launch origin on failure', () => {
  const demo = describeOrigin({
    ...initialObservation('demo'),
    observation: null,
    elapsedSeconds: 3700.75,
    playing: false,
  })!
  expect(demo.summary).toBe('Fictional demo · 01:01:40 · Paused')
  expect(destinations(demo).return.label).toBe('View example sky')
  expect(interruptedDestination('guided', demo)).toBe('Back to demo')
  expect(interruptedDestination('observation', demo)).toBe('View example sky')
  expect(interruptedDestination('observation', null)).toBe('Back to observation')
  expect(interruptedDestination('flight', demo)).toBe('Back to flight')
})

it('reserves restoration language for actually leaving the visit', () => {
  const origin = describeOrigin(initialObservation('watchPerseids'))!
  const leave = exampleConfirmation('inspect', null, origin)
  const restart = exampleConfirmation('inspect', 'inspect', origin)
  const change = exampleConfirmation('inspect', 'split', origin)
  expect(leave.detail).toContain(origin.summary)
  expect(leave.action).toBe('Discard edits and leave')
  expect(restart.action).toBe('Discard edits and restart')
  expect(change.title).toContain('Inspect a split')
  expect(change.action).toBe('Discard edits and switch')
  for (const prompt of [change, restart]) {
    expect(prompt.detail).toContain('Leave example')
    expect(prompt.detail).toContain('Perseids')
  }
})

it.each([true, false])(
  'keeps the immediate return primary across visits (compact %s)',
  (compact) => {
    expect(exitsFor(false, false, true, compact)).toEqual({
      primary: compact ? null : 'leave',
      other: compact ? ['leave'] : [],
      grouped: compact,
    })
    expect(exitsFor(true, false, false, compact)).toEqual({
      primary: 'return',
      other: ['continue'],
      grouped: compact,
    })
    expect(exitsFor(true, false, true, compact)).toEqual({
      primary: 'return',
      other: ['leave', 'continue'],
      grouped: true,
    })
    expect(exitsFor(true, true, false, compact)).toEqual({
      primary: 'flight',
      other: ['return', 'continue'],
      grouped: true,
    })
    expect(exitsFor(true, true, true, compact)).toEqual({
      primary: 'flight',
      other: ['leave', 'return', 'continue'],
      grouped: true,
    })
  },
)

it('matches the return cue to the inclusive Flight span, even before entry in Recovery', () => {
  const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
  const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
  const selected = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
  const flightStop = selected.utcMs + 2500
  for (const [utcMs, here] of [
    [selected.utcMs - 1, false],
    [selected.utcMs, true],
    [flightStop, true],
    [flightStop + 1, false],
  ] as const) {
    const useCursor = returnsAtStudyCursor({ selected, utcMs, flightStop })
    expect(useCursor).toBe(here)
    expect(destinations(null, useCursor).flight.hint).toBe(here ? 'This time' : 'Prior time')
  }
})
