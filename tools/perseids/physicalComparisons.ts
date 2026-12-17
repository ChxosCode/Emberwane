import { perseidCalibration as fit } from '../../src/simulation/flights/perseidCalibration'
import observations from '../../docs/perseids/physical-observations.json'
import { chord, compareModels } from './physical'

// The observed magnitude fixes a test mass, not a photometric validation.
// Median height, duration and percentile bounds are never solver inputs.
export function proxyMassMg(mag: number, speed: number) {
  return (
    1000 *
    10 **
      ((fit.magnitudeIntercept - fit.speedCoefficient * Math.log10(speed) - mag) /
        fit.massCoefficient)
  )
}

export function gmnGroups() {
  return observations.seasons.flatMap((season) =>
    season.groups.map((g) => {
      const massMg = proxyMassMg(g.magnitude, g.initialKmS)
      const models = compareModels(chord(massMg, g.elevationDeg, g.initialKmS))
      return {
        year: season.year,
        fromMag: g.fromMag,
        fromDeg: g.fromDeg,
        n: g.n,
        massMg,
        peakDeltaKm: models.map((m) => m.peakKm! - g.peakKm[1]!),
        magnitudeDelta: models.map((m) => m.magnitude! - g.magnitude),
        clippedStartOrEnd: models.map((m) => m.clipped),
      }
    }),
  )
}

// Buccongello et al. (2024), table 13, PER #1–5. Model-inferred inputs.
// Apply the published speed and zenith angle at our own 120 km boundary.
export const camoEvents = [
  [7.5, 59.927, 30.263, 232],
  [5.7, 59.9, 39.738, 900],
  [6.5, 61.181, 45.743, 274],
  [5.7, 60.775, 41.341, 207],
  [2.4, 57.59, 27.559, 214],
] as const

export function camoComparison() {
  return camoEvents.map(([massMg, speedKmS, zenithDeg, fittedDensity], i) => {
    const models = compareModels(chord(massMg, 90 - zenithDeg, speedKmS))
    return { case: i + 1, massMg, speedKmS, zenithDeg, fittedDensity, models }
  })
}
