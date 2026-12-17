import { DEG, horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import { dot } from '../../astronomy/vector'
import type { FlashSettings, FlashSource } from './types'

// A local spherical Earth in km. The site's extinction specifies the entire
// zenith column *above* it. Avoid a second correction for site altitude.
const EARTH = 6371
const TOP = 30
const MOLECULAR_HEIGHT = 8
const AEROSOL_ALBEDO = 0.9
const RAYLEIGH = 3 / (16 * Math.PI)

/** Quadrature on [0, 1]. The integration variable on the viewing leg is
 * sqrt(fraction of the path) to concentrate points in the aerosol layer. */
function gauss(n: number) {
  const rule = []
  for (let i = 0; i < n; i++) {
    let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5))
    let derivative = 0
    for (let iteration = 0; iteration < 10; iteration++) {
      let p = 1,
        q = 0
      for (let k = 1; k <= n; k++) {
        const r = p
        p = ((2 * k - 1) * x * p - (k - 1) * q) / k
        q = r
      }
      derivative = (n * (x * p - q)) / (x * x - 1)
      const update = p / derivative
      x -= update
      if (Math.abs(update) < 1e-15) break
    }
    rule.push({ u: (1 - x) / 2, w: 1 / ((1 - x * x) * derivative * derivative) })
  }
  return rule
}
const coarse = gauss(18)
const fine = gauss(72)
const leg = gauss(48)

// The height along an outward ray is h + mu*s + s²/(2R) to leading
// order near the horizon. Tabulate the resulting exponential column in
// one dimension. t = mu / (mu + sqrt(H/R)) removes the grazing singularity.
// Integrate the dimensionless column only on first use.
const BINS = 128
let columns: Float64Array | undefined
function slant(mu: number, root: number) {
  if (!columns) {
    columns = new Float64Array(BINS + 1)
    for (let i = 0; i <= BINS; i++) {
      const t = i / BINS
      let sum = 0
      for (const { u, w } of leg) {
        const x = u * 40
        sum += 40 * w * Math.exp(-t * x - 0.5 * (1 - t) ** 2 * x * x)
      }
      columns[i] = sum
    }
  }
  const scale = 1 / (mu + root)
  const f = BINS * mu * scale
  const i = Math.floor(f)
  return scale * (columns[i]! + (columns[i + 1]! - columns[i]!) * (f - i))
}

export function atmosphere(s: FlashSettings, extinction: number, elevationM: number) {
  if (!(
    Number.isFinite(elevationM) &&
    Number.isFinite(extinction) &&
    extinction >= 0 &&
    s.aerosolShare >= 0 &&
    s.aerosolShare <= 1 &&
    s.directionality >= 0 &&
    s.directionality < 1 &&
    s.scaleHeightKm > 0 &&
    Number.isFinite(s.scaleHeightKm)
  ))
    throw new RangeError('Invalid flash atmosphere')
  const tau = extinction * 0.4 * Math.LN10
  const R = EARTH + Math.max(0, elevationM / 1000)
  const g = s.directionality
  return {
    R,
    molecular: tau * (1 - s.aerosolShare),
    aerosol: tau * s.aerosolShare,
    H: s.scaleHeightKm,
    rootM: Math.sqrt(MOLECULAR_HEIGHT / R),
    rootA: Math.sqrt(s.scaleHeightKm / R),
    g,
    phase: ((2 * (1 - g * g)) / (2 + g * g)) * AEROSOL_ALBEDO,
  }
}
type Atmosphere = ReturnType<typeof atmosphere>

function densities(m: Atmosphere, height: number) {
  return {
    molecular: m.molecular * Math.exp(-height / MOLECULAR_HEIGHT),
    aerosol: m.aerosol * Math.exp(-height / m.H),
  }
}
type Density = ReturnType<typeof densities>

function column(m: Atmosphere, p: Density, mu: number) {
  return p.molecular * slant(mu, m.rootM) + p.aerosol * slant(mu, m.rootA)
}

/** Independent, direct integration of extinction on a chord between two
 * points with given squared radii. Interpolate squared radius exactly. */
function depth(m: Atmosphere, r0: number, r1: number, d: number) {
  let sum = 0
  for (const { u, w } of leg) {
    const h = Math.sqrt(r0 + u * (r1 - r0 - (1 - u) * d * d)) - m.R
    const b = densities(m, h)
    sum += w * (b.molecular / MOLECULAR_HEIGHT + b.aerosol / m.H)
  }
  return d * sum
}

export function sightLine(m: Atmosphere, altitudeDeg: number, reference = false) {
  const up = Math.sin(altitudeDeg * DEG)
  const range = Math.sqrt((m.R * up) ** 2 + TOP * (2 * m.R + TOP)) - m.R * up
  const base = reference ? 0 : column(m, m, up)
  const radial = m.R * m.R
  return (reference ? fine : coarse).map(({ u, w }) => {
    const s = range * u * u
    const r2 = radial + s * (2 * m.R * up + s)
    const radius = Math.sqrt(r2)
    const b = densities(m, radius - m.R)
    const tau = reference
      ? depth(m, radial, r2, s)
      : Math.max(0, base - column(m, b, (m.R * up + s) / radius))
    const weight = RAYLEIGH * Math.exp(-tau) * 2 * range * u * w
    return {
      ...b,
      s,
      r2,
      radius,
      rayleigh: (weight * b.molecular) / MOLECULAR_HEIGHT,
      aerosolPhase: (weight * b.aerosol * m.phase) / m.H,
    }
  })
}
type Path = ReturnType<typeof sightLine>

export function emitter(m: Atmosphere, source: FlashSource) {
  const r = source.enu
  const range2 = dot(r, r)
  const r2 = m.R * m.R + 2 * m.R * r.z + range2
  const radius = Math.sqrt(r2)
  if (!(Number.isFinite(range2) && Number.isFinite(source.lux100) && source.lux100 >= 0)) {
    throw new RangeError('Invalid flash source')
  }
  return { ...densities(m, radius - m.R), range2, r2, radius, flux: source.lux100 * 10000 }
}
type Emitter = ReturnType<typeof emitter>

/** Source → volume element → observer. Cosine is positive for forward
 * scattering. Angular spread is atmospheric, independent of camera optics. */
export function scatter(
  m: Atmosphere,
  source: Emitter,
  path: Path,
  along: number,
  reference = false,
) {
  if (!source.flux || source.radius < EARTH) return 0
  let result = 0
  for (const p of path) {
    const d2 = source.range2 + p.s * (p.s - 2 * along)
    const d = Math.sqrt(Math.max(d2, 1e-12))
    const delta = source.r2 - p.r2
    const mu = (delta - d2) / (2 * d * p.radius)
    const atSource = (delta + d2) / (2 * d * source.radius)
    // Test the closest point only when it lies inside this finite chord.
    const tangent2 = mu < 0 && atSource > 0 ? p.r2 * (1 - mu * mu) : null
    if (tangent2 !== null && tangent2 < EARTH * EARTH) continue
    let tau: number
    if (reference) tau = depth(m, p.r2, source.r2, d)
    else if (tangent2 !== null) {
      // The two outward half-chords share the tangent column.
      const tangent = densities(m, Math.sqrt(tangent2) - m.R)
      tau = 2 * column(m, tangent, 0) - column(m, p, -mu) - column(m, source, atSource)
    } else if (mu >= 0) {
      tau = column(m, p, mu) - column(m, source, atSource)
    } else {
      tau = column(m, source, -atSource) - column(m, p, -mu)
    }
    // A low trial can enter the scattering layer itself. Limit the
    // unresolved near-field contribution smoothly, without a singular
    // point or a sudden change from forward to backward scattering.
    const spread2 = d2 < 100 ? d2 + 9 * (1 - d2 / 100) ** 2 : d2
    const c = Math.max(-1, Math.min(1, (along - p.s) / (d2 < 100 ? Math.sqrt(spread2) : d)))
    const den = 1 + m.g * m.g - 2 * m.g * c
    const phase = (1 + c * c) * (p.rayleigh + p.aerosolPhase / (den * Math.sqrt(den)))
    result += (phase * Math.exp(-Math.max(0, tau))) / spread2
  }
  return source.flux * result
}

function probe(
  sources: readonly FlashSource[],
  direction: Horizontal,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
  reference: boolean,
) {
  const dir = horizontalToEnu(direction)
  const m = atmosphere(settings, extinction, elevationM)
  if (direction.altitudeDeg < 0 || !sources.length || !extinction) return 0
  const path = sightLine(m, direction.altitudeDeg, reference)
  let value = 0
  for (const source of sources) {
    value += scatter(m, emitter(m, source), path, dot(dir, source.enu), reference)
  }
  return value
}

/** Single scattering in cd/m² at a sky direction. Neither the direct head
 * nor display gain contributes. Terrain masks the resulting viewing ray. */
export function fastScatter(
  sources: readonly FlashSource[],
  direction: Horizontal,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
) {
  return probe(sources, direction, settings, extinction, elevationM, false)
}

/** Higher-order probe with explicit numerical extinction on both legs. */
export function referenceScatter(
  sources: readonly FlashSource[],
  direction: Horizontal,
  settings: FlashSettings,
  extinction: number,
  elevationM: number,
) {
  return probe(sources, direction, settings, extinction, elevationM, true)
}
