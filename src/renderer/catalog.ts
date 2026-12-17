import catalogUrl from '../assets/catalog-hyg41.csv?url'

export interface CatalogStar {
  readonly hip: number
  readonly raDeg: number
  readonly decDeg: number
  readonly magnitude: number
  readonly bv: number | null
}

export type Catalog = readonly CatalogStar[]

// A common display response for point sources and time-integrated meteor light.
// Input is linear intensity relative to magnitude zero. Apply after adding light.
const shoulder = 1.1
const exposure = 3.5
const gamma = 0.45

export function displayPower(intensity: number): number {
  return shoulder * -Math.expm1(-exposure * Math.max(0, intensity) ** gamma)
}

export const DISPLAY_POWER_GLSL = `
float displayPower(float intensity) {
  return ${shoulder} * (1.0 - exp(-${exposure} * pow(max(intensity, 0.0), ${gamma})));
}
`

/** Only the five numeric columns emitted by docs/import-catalog.py. */
export function parseCatalog(csv: string): Catalog {
  const stars: CatalogStar[] = []
  for (const row of csv.split(/\r?\n/)) {
    if (!row || row.startsWith('#') || row.startsWith('hip,')) continue
    const [hip, ra, dec, v, color] = row.split(',')
    const star = {
      hip: Number(hip),
      raDeg: Number(ra) * 15,
      decDeg: Number(dec),
      magnitude: Number(v),
      bv: color === '' ? null : Number(color),
    }
    if (
      !Number.isInteger(star.hip) ||
      star.hip <= 0 ||
      !ra ||
      !dec ||
      !v ||
      !(star.raDeg >= 0 && star.raDeg < 360) ||
      !(Math.abs(star.decDeg) <= 90) ||
      !Number.isFinite(star.magnitude) ||
      (star.bv !== null && !Number.isFinite(star.bv))
    ) {
      throw new Error('Invalid HYG star record')
    }
    stars.push(star)
  }
  if (!stars.length) throw new Error('Empty HYG star catalog')
  return stars
}

// The browser checks the exact version and order used by guides and Recovery.
// Keep smaller synthetic catalogs valid for callers of parseCatalog.
let retryCatalog = false
export async function loadCatalog(signal?: AbortSignal): Promise<Catalog> {
  try {
    const response = await fetch(catalogUrl, {
      signal: signal ?? null,
      integrity: 'sha256-TBwzTkbzZkTIXsCQ65qlZiMOuYRBpa68pt1RaOwKyAI=',
      cache: retryCatalog ? 'reload' : 'default',
    })
    if (!response.ok) throw new Error('Could not load the local HYG star catalog')
    const text = await response.text()
    signal?.throwIfAborted()
    const stars = parseCatalog(text)
    if (stars.length !== 8870 || new Set(stars.map((star) => star.hip)).size !== stars.length)
      throw new Error('Incomplete or duplicate HYG records')
    retryCatalog = false
    return stars
  } catch (cause) {
    if (!signal?.aborted) retryCatalog = true
    throw cause
  }
}
