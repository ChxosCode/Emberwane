// Offline Chicago examples shared by the illumination and surface studies.
import { createArrivals, entryRegion } from '../arrivals'
import { flightObserver } from '../flights/observer'
import { breakupDefaults } from '../fragmentation'
import { resolveMaterial } from '../materials'
import { gmnPhotometry } from '../photometry'
import { numericalSolution, solveTrace } from '../solutions'

export const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
export const observer = flightObserver(site)
const arrival = (utc: number) =>
  createArrivals(837294).between(utc, utc + 1, entryRegion(site, 150))[0]!
export const small = arrival(Date.UTC(2026, 11, 14, 8, 1, 26, 533))
const large = arrival(Date.UTC(2026, 11, 14, 8, 6, 6, 654))
const body = resolveMaterial(small, 'reference').thermal
const trial = {
  massMg: 1e6,
  speedKmS: small.relativeKmS,
  densityKgM3: body.bulkDensityKgM3,
  heatMJkg: body.heatOfAblationJKg / 1e6,
  efficiencyPercent: gmnPhotometry.efficiency * 100,
}
export const flights = {
  reference: numericalSolution(solveTrace(small, 'thermal')),
  bright: numericalSolution(solveTrace(large, 'thermal')),
  trial: numericalSolution(solveTrace(small, 'experiment', trial)),
  dust: numericalSolution(
    solveTrace(large, 'thermal', undefined, { breakup: breakupDefaults('dust') }),
  ),
  combined: numericalSolution(
    solveTrace(large, 'thermal', undefined, { breakup: breakupDefaults('combined') }),
  ),
}
