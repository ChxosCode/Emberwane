import { expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { createFlight } from '../simulation/flights/model'
import { perseidDefinition as per } from '../simulation/showers/perseidDefinition'
import { brightestEntry, createFlightView } from './flights'

it('retains the same Perseid when the observer changes exposure, mass cuts or time', () => {
  const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
  const seed = 837294,
    t = Date.UTC(2026, 7, 13, 8)
  const entries = createArrivals(seed, per).between(t, t + 60_000, entryRegion(site, 150))
  const entry = brightestEntry(entries, site, per)!
  const peak = createFlight(entry, per)!
  const view = createFlightView(site, seed, per)
  const visible = view.sample(peak.peakMs, 0.022, false).flights
  expect(visible).toContainEqual(peak)
  expect(view.sample(peak.peakMs, 0.2, true).flights).toEqual(
    visible.filter((f) => f.entry.massMg >= 0.2),
  )
  expect(view.sample(Date.UTC(2026, 11, 14), 0, false).flights).toEqual([])
  expect(view.sample(peak.peakMs, 0, true).flights).toEqual(visible)
})
