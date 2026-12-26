import {
  DEG,
  enuToHorizontal,
  equatorialToEci,
  horizontalToEnu,
  rotate,
  type Horizontal,
} from '../../astronomy/frames'
import { equatorialToHorizontal } from '../../astronomy/observation'
import { dot, magnitude, type Vec3 } from '../../astronomy/vector'
import { fieldAt, type FlashField, type SurfaceBeam } from '../illumination'
import { luminance, type Environment } from '../visibility/environment'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { FIELD_RADIUS_DEG } from '../visibility/sightings'
import { baselineLimit, contrastLossMag, veilingLuminance } from './stimulus'
import type { PerceptionSettings, PerceptionState, StarTarget } from './types'

/** The observer uses catalog records only. No display power or decorative points. */
export interface Star {
  readonly hip: number
  readonly raDeg: number
  readonly decDeg: number
  readonly magnitude: number
}

export interface StarReading {
  readonly hip: number | null
  readonly direction: Horizontal
  readonly separationDeg: number
  readonly magnitude: number
  readonly baselineLimitMag: number
  readonly contrastLimitMag: number
  readonly effectiveLimitMag: number
  readonly marginMag: number
  readonly blocked: boolean
  readonly inField: boolean
  readonly cloudTransmission?: number
}

export interface StarStudy {
  /** Signed limit minus catalog V across the full sky. Hidden entries are −∞. */
  readonly baselineMargins: Float32Array
  readonly margins: Float32Array
  /** Counts in the fixed observation cone only. */
  readonly inFieldCount: number
  readonly baselineCount: number
  readonly contrastCount: number
  readonly visibleCount: number
  readonly lostCount: number
  readonly target: StarReading | null
}

type Obstruction = (direction: Horizontal) => boolean
const minimumCos = Math.cos(FIELD_RADIUS_DEG * DEG)

export function starDirection(star: Star, env: Environment): Horizontal {
  return equatorialToHorizontal(star, env.sky.eciToEnu)
}

// Match the physical disks and enable switches used by the celestial renderer.
function obstruction(env: Environment, blocked?: Obstruction) {
  const sun = horizontalToEnu(env.sky.sun)
  const moon = horizontalToEnu(env.moon)
  const sunCos = Math.cos(Math.asin(695700 / magnitude(env.sky.sunEciKm)))
  const moonCos = Math.cos((env.moon.diameterDeg * DEG) / 2)
  return (enu: Vec3, direction: Horizontal) =>
    enu.z <= 0 ||
    (env.conditions.sunlight && dot(sun, enu) > sunCos) ||
    (env.conditions.moonlight && dot(moon, enu) > moonCos) ||
    !!blocked?.(direction)
}

/** Read one target without scanning other stars. A synthetic star stays at
 * the gaze direction. The catalog case follows Earth rotation. The supplied
 * scattered luminance is physical and excludes glare and display gain. */
export function readStar(
  star: Star | null,
  target: StarTarget,
  env: Environment,
  settings: PerceptionSettings,
  state: PerceptionState,
  scatterCdM2: number,
  beams: readonly SurfaceBeam[],
  blocked?: Obstruction,
): StarReading {
  const direction = star ? starDirection(star, env) : settings.gaze
  const enu = horizontalToEnu(direction)
  const cosine = star ? dot(enu, horizontalToEnu(settings.gaze)) : 1
  const hidden = obstruction(env, blocked)(enu, direction)
  const magnitude = star?.magnitude ?? target.magnitude
  const utc = env.clouds ? state.utcMs : undefined
  const sky = env.sample(direction, utc)
  const base = baselineLimit(direction, env, sky, utc)
  const added = scatterCdM2 + (settings.glare ? veilingLuminance(beams, enu) : 0)
  const contrast = base - contrastLossMag(luminance(sky.skyMag), added)
  const effective = contrast - state.deficitMag
  const airLimit =
    sky.limit -
    (extinctionMag(direction.altitudeDeg, env.conditions.extinction) - env.conditions.extinction)
  return {
    hip: star?.hip ?? null,
    direction,
    separationDeg: Math.acos(Math.max(-1, Math.min(1, cosine))) / DEG,
    magnitude,
    baselineLimitMag: base,
    contrastLimitMag: contrast,
    effectiveLimitMag: effective,
    marginMag: hidden ? -Infinity : effective - magnitude,
    blocked: hidden,
    inField: cosine >= minimumCos,
    ...(env.clouds && !hidden && { cloudTransmission: transmission(Math.max(0, airLimit - base)) }),
  }
}

interface Projected {
  readonly index: number
  readonly enu: Vec3
  readonly direction: Horizontal
  readonly background: number
  readonly margin: number
}

/** Rebuild rotation, atmospheric transmission and occultation only when the
 * observer's sky snapshot or terrain changes. The gaze is never the camera.
 * Reusing a result at a later UTC cannot modify an earlier margins array. */
export function createStarStudy(catalog: readonly Star[]) {
  const vectors = catalog.map(equatorialToEci)
  const lookup = new Map(catalog.map((star, index) => [star.hip, index]))
  let previous: Environment | undefined
  let sampledAt: number | undefined
  let mask: Obstruction | undefined
  let projected: Projected[] = []
  let baselineMargins: Float32Array
  function project(env: Environment, blocked?: Obstruction, utcMs?: number) {
    const hidden = obstruction(env, blocked)
    projected = []
    baselineMargins = new Float32Array(catalog.length).fill(-Infinity)
    for (let i = 0; i < vectors.length; i++) {
      const enu = rotate(vectors[i]!, env.sky.eciToEnu)
      if (enu.z <= 0) continue
      const direction = enuToHorizontal(enu)
      if (hidden(enu, direction)) continue
      const broad = utcMs !== undefined && env.clouds ? env.clouds.catalog(direction, utcMs) : null
      const sky = broad?.sky ?? env.sample(direction, utcMs)
      const margin =
        baselineLimit(direction, env.clouds?.base ?? env, sky, utcMs) -
        (broad?.lossMag ?? 0) -
        catalog[i]!.magnitude
      baselineMargins[i] = margin
      projected.push({ index: i, enu, direction, background: luminance(sky.skyMag), margin })
    }
    previous = env
    sampledAt = utcMs
    mask = blocked
  }

  return (
    env: Environment,
    settings: PerceptionSettings,
    state: PerceptionState,
    field: FlashField | null,
    beams: readonly SurfaceBeam[],
    target: StarTarget,
    blocked?: Obstruction,
  ): StarStudy => {
    // The full catalog is a broad estimate anchored to the same 250 ms
    // UTC intervals as the cloud background. Individual target, glare and
    // delayed response measurements below always use the exact instant.
    const utc = env.clouds ? Math.floor(state.utcMs / 250) * 250 : undefined
    if (previous !== env || mask !== blocked || utc !== sampledAt) project(env, blocked, utc)
    const gaze = horizontalToEnu(settings.gaze)
    const glare = settings.glare && beams.length > 0
    const margins = baselineMargins.slice()
    let inFieldCount = 0,
      baselineCount = 0,
      contrastCount = 0,
      visibleCount = 0
    for (const p of projected) {
      const added =
        (field ? fieldAt(field, p.direction) : 0) + (glare ? veilingLuminance(beams, p.enu) : 0)
      const contrast = p.margin - (added ? contrastLossMag(p.background, added) : 0)
      const effective = contrast - state.deficitMag
      margins[p.index] = effective
      if (dot(gaze, p.enu) < minimumCos) continue
      inFieldCount++
      if (p.margin >= 0) baselineCount++
      if (contrast >= 0) contrastCount++
      if (effective >= 0) visibleCount++
    }
    const index = target.hip === null ? undefined : lookup.get(target.hip)
    const star = target.hip === null ? null : index === undefined ? undefined : catalog[index]
    const reading =
      star === undefined
        ? null
        : readStar(
            star,
            target,
            env,
            settings,
            state,
            star ? (field ? fieldAt(field, starDirection(star, env)) : 0) : state.scatterCdM2,
            beams,
            blocked,
          )
    // Refine just the tracked source for the preview. Aggregate counts
    // use the same sampling for every target and never depend on selection.
    let baseline = baselineMargins
    if (env.clouds && index !== undefined && reading && !reading.blocked) {
      baseline = baselineMargins.slice()
      baseline[index] = reading.baselineLimitMag - reading.magnitude
      margins[index] = reading.marginMag
    }
    return {
      baselineMargins: baseline,
      margins,
      inFieldCount,
      baselineCount,
      contrastCount,
      visibleCount,
      lostCount: baselineCount - visibleCount,
      target: reading,
    }
  }
}
