import { MS_PER_DAY } from '../time'
import { tracks } from './data/tracks'
import { checkSamples } from './data/photometryChecks'
import type { CometId } from './catalog'

export interface VisualEstimate {
  readonly id: CometId
  readonly utcMs: number
  readonly magnitude: number
  readonly source: string
  readonly role: 'fit' | 'check'
  readonly estimateCount: number
  readonly observerCount: number
  readonly observerDays: number
  readonly instruments: readonly string[]
  /** Original ICQ magnitude method codes, separate from the instrument column. */
  readonly methods: readonly string[]
}

function instruments(codes: string) {
  const labels = []
  if (codes.includes('E')) labels.push('Unaided eye')
  if (codes.includes('B')) labels.push('Binoculars')
  if (/[LRT]/.test(codes)) labels.push('Telescope')
  if (codes.includes('A')) labels.push('Camera lens')
  return labels
}

// Validation markers are never fed back into a fit.
export const observations: readonly VisualEstimate[] = checkSamples.map(
  ([
    id,
    instant,
    magnitude,
    page,
    estimateCount,
    observerCount,
    observerDays,
    scopes,
    methods,
  ]) => ({
    id,
    utcMs: Date.parse(instant),
    magnitude,
    source: page === null ? 'Comet Observations' : 'ICQ · p. ' + page,
    role: 'check',
    estimateCount,
    observerCount,
    observerDays,
    instruments: instruments(scopes),
    methods: [...methods],
  }),
)

function blend(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, x))
  return a + (b - a) * t * t * (3 - 2 * t)
}

// Published VdS/FGK fits, smoothed across the changes of regime.
// The observer-distance term is applied once, outside the fits.
// See docs/comet-photometry.md for provenance and model limitations.
function reducedMagnitude(id: CometId, days: number, logR: number) {
  switch (id) {
    case 'hale-bopp': {
      const inbound = blend(6.6 * logR, -0.8 + 12.5 * logR, (days + 65) / 10)
      return blend(inbound, -1 + 8 * logR, (days + 5) / 10)
    }
    case 'neowise':
      return blend(7.1 + 13.1 * logR, 6.3 + 10 * logR, (days + 4) / 8)
    case 'mcnaught':
      return blend(6.2 + 12 * logR, 4.1 + 11.2 * logR, (days + 2) / 4)
  }
}

/** Apparent integrated visual magnitude before local extinction.
 * scatteringMag is the signed adjustment already included in magnitude.
 * A constrained estimate denotes nearby observational support, never a
 * measurement of a particular site's sky. */
export function photometry(
  id: CometId,
  utcMs: number,
  rAu: number,
  deltaAu: number,
  phaseDeg: number,
) {
  const days = (utcMs - tracks[id].perihelionUtcMs) / MS_PER_DAY
  // McNaught's published laws bracket a four-day gap. Only in that gap
  // add a bounded high-phase surrogate. Outside it, the empirical curves
  // already describe the observed light including any scattering.
  const scatteringMag =
    id === 'mcnaught'
      ? blend(0, -1, (phaseDeg - 125) / 25) * blend(1, 0, (Math.abs(days) - 1.2) / 0.8)
      : 0
  const magnitude =
    reducedMagnitude(id, days, Math.log10(rAu)) + 5 * Math.log10(deltaAu) + scatteringMag
  const supported = observations.some(
    (p) => p.id === id && Math.abs(utcMs - p.utcMs) <= 5 * MS_PER_DAY,
  )
  const evidence: 'constrained' | 'estimated' = supported ? 'constrained' : 'estimated'
  return { magnitude, scatteringMag, evidence }
}
