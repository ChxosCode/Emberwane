import { expect, it } from 'vitest'
import { stepDuration, timeFromFlightEnd } from './timelineSteps'

it.each([
  [-1000, '1 second before flight end'],
  [-258.4, '0.258 seconds before flight end'],
  [0, 'At flight end'],
  [1, '0.001 seconds after flight end'],
  [10, '0.01 seconds after flight end'],
  [1000, '1 second after flight end'],
  [10_010, '10.01 seconds after flight end'],
  [60_000, '60 seconds after flight end'],
  [60_100, '60.1 seconds after flight end'],
  [900_000, '900 seconds after flight end'],
  [NaN, 'Time unavailable'],
] as const)('describes a %s ms offset at millisecond precision', (ms, text) => {
  expect(timeFromFlightEnd(ms)).toBe(text)
})

it.each([
  [1, '1 millisecond'],
  [10, '10 milliseconds'],
  [100, '100 milliseconds'],
  [1000, '1 second'],
  [10_000, '10 seconds'],
] as const)('names the %s ms transport step', (ms, text) => {
  expect(stepDuration(ms)).toBe(text)
})
