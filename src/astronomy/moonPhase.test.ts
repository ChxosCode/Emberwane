import { expect, it } from 'vitest'
import { observeAt } from './observation'
import { moonPhaseName } from './moonPhase'

// USNO, primary phases in December 2026 (UT), with intermediate examples.
// https://aa.usno.navy.mil/calculated/moon/phases?date=2026-12-01&format=p&nump=8&submit=Get+Data
it.each([
  ['2026-12-09T00:52Z', 'New moon'],
  ['2026-12-14T00:30Z', 'Waxing crescent'],
  ['2026-12-17T05:42Z', 'First quarter'],
  ['2026-12-21T00:00Z', 'Waxing gibbous'],
  ['2026-12-24T01:28Z', 'Full moon'],
  ['2026-12-27T00:00Z', 'Waning gibbous'],
  ['2026-12-30T18:59Z', 'Last quarter'],
  ['2027-01-02T00:00Z', 'Waning crescent'],
])('names the lunar phase at %s independent of the site', (utc, expected) => {
  const epochUtcMs = Date.parse(utc)
  for (const site of [
    { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
    { latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 },
  ]) {
    expect(moonPhaseName(observeAt({ site, epochUtcMs }, 0).jdTt)).toBe(expected)
  }
})
