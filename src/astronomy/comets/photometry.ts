import { MS_PER_DAY } from '../time'
import { tracks } from './data/tracks'
import type { CometId } from './catalog'

// Inclusive, merged five-day windows around the study observations. Keep
// the validation rows out of the app. photometry.test.ts checks the bounds.
const evidenceWindows: Record<CometId, readonly (readonly [number, number])[]> = {
  'hale-bopp': [
    [852175296000, 853039296000],
    [853816896000, 862257312000],
  ],
  neowise: [
    [1590869376000, 1591733376000],
    [1593611582000, 1598736096000],
    [1598976288000, 1599905088000],
  ],
  mcnaught: [
    [1167289920000, 1171623312000],
    [1173177216000, 1174041216000],
  ],
}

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
  const supported = evidenceWindows[id].some(([start, end]) => utcMs >= start && utcMs <= end)
  const evidence: 'constrained' | 'estimated' = supported ? 'constrained' : 'estimated'
  return { magnitude, scatteringMag, evidence }
}
