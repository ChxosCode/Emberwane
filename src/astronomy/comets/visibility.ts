import { terrainBlocks, type Terrain } from '../../landscapes/obstruction'
import { cloudDirection } from '../../simulation/clouds/direct'
import type { Weather } from '../../simulation/clouds/weather'
import { extinctionMag, transmission } from '../../simulation/visibility/atmosphere'
import {
  environment,
  luminance,
  stellarLimit,
  ZERO_LUX,
  type Conditions,
  type Environment,
} from '../../simulation/visibility/environment'
import type { ObserverSite } from '../earth'
import { DEG, enuToHorizontal, horizontalToEnu, type Horizontal } from '../frames'
import { observeAt } from '../observation'
import { dot, magnitude } from '../vector'
import { activityAt, type CometActivity } from './activity'
import { comaProfile } from './coma'
import { cometCatalog, cometPosition, covers, type CometId } from './index'

export interface CometVisibilityInput {
  readonly id: CometId
  readonly site: ObserverSite
  readonly skyUtcMs: number
  readonly appearanceUtcMs: number
  readonly conditions: Conditions
  readonly weather?: Weather | null
  readonly terrain?: Terrain | null
  readonly probe: Horizontal
}

export interface CometSightline extends Horizontal {
  readonly obstruction: 'horizon' | 'terrain' | 'sun' | 'moon' | 'none'
  /** Path quantities are unavailable where an opaque foreground blocks the ray. */
  readonly skyMag: number | null
  readonly airLossMag: number | null
  readonly airTransmission: number | null
  readonly cloudTransmission: number | null
  readonly totalTransmission: number
}

export interface CometVisibility {
  readonly skyUtcMs: number
  readonly appearanceUtcMs: number
  readonly head: CometSightline
  readonly probe: CometSightline
  /** Integrated visual magnitude above the atmosphere. */
  readonly magnitude: number
  readonly comaDiameterDeg: number
  /** Fraction of the coma's light reaching the site, including occlusion. */
  readonly comaTransmission: number
  readonly receivedMagnitude: number | null
  /** Qualitative estimate for the coma alone. Dust and plasma can remain visible. */
  readonly contrast: 'obscured' | 'difficult' | 'faint' | 'prominent'
}

function sightlines(env: Environment, terrain?: Terrain | null) {
  const { sky, moon, conditions } = env
  const sunAxis = horizontalToEnu(sky.sun)
  const moonAxis = horizontalToEnu(moon)
  const sunLimb = Math.cos(Math.asin(695700 / magnitude(sky.sunEciKm)))
  const moonLimb = Math.cos(0.5 * moon.diameterDeg * DEG)
  function obstruction(d: Horizontal, ray: ReturnType<typeof horizontalToEnu>) {
    if (d.altitudeDeg <= 0) return 'horizon'
    if (terrain && terrainBlocks(terrain, d)) return 'terrain'
    if (conditions.moonlight && dot(ray, moonAxis) >= moonLimb) return 'moon'
    if (conditions.sunlight && dot(ray, sunAxis) >= sunLimb) return 'sun'
    return 'none'
  }
  return ({ azimuthDeg, altitudeDeg }: Horizontal): CometSightline => {
    const d = { azimuthDeg, altitudeDeg }
    const ray = horizontalToEnu(d)
    const blocked = obstruction(d, ray)
    if (blocked !== 'none') {
      return {
        ...d,
        obstruction: blocked,
        skyMag: null,
        airLossMag: null,
        airTransmission: null,
        cloudTransmission: null,
        totalTransmission: 0,
      }
    }
    const airLossMag = extinctionMag(altitudeDeg, conditions.extinction)
    const airTransmission = transmission(airLossMag)
    // Background scattering and the direct beam are different paths. Only
    // the latter attenuates the comet, at the exact fractional sky instant.
    const cloudTransmission = env.clouds?.optics.ray(cloudDirection(ray), sky.utcMs) ?? 1
    return {
      ...d,
      obstruction: 'none',
      skyMag: env.sample(d, sky.utcMs).skyMag,
      airLossMag,
      airTransmission,
      cloudTransmission,
      totalTransmission: airTransmission * cloudTransmission,
    }
  }
}

// Crumey (2014), doi:10.1093/mnras/stu992, eqs. 39–44. Convert from
// threshold contrast to illuminance in lux for a uniform circular target.
// Retain Emberwane's continuous point-source limit at small areas. That
// term already includes the 1.4 field factor used for the large-area term.
function thresholdLux(background: number, areaSr: number) {
  const B = Math.max(1e-5, background)
  const x = B ** -0.25
  const floor = Math.sqrt(9.606e-6 * x * x - 4.112e-5 * x + 5.019e-5) + 4.837e-3 * x - 4.884e-3
  const q =
    B < 0.193 ? 0.6 : B < 3.4 ? 0.8861 + 0.4 * Math.log10(B) : 1.146 - 0.0885 * Math.log10(B)
  const point = ZERO_LUX * 10 ** (-0.4 * stellarLimit(B))
  const extended = 1.4 * B * floor * areaSr
  return (point ** q + extended ** q) ** (1 / q)
}

// Concentric apertures resolve both the central condensation and its halo.
// Radii in units of the model diameter, ending at six outer sigmas.
const apertures = [
  0.012, 0.025, 0.04, 0.065, 0.1, 0.15, 0.22, 0.32, 0.46, 0.65, 0.9, 1.25, 1.8, 2.4, 3.18,
]
const spokes = 12
function* measureComa(
  head: Horizontal,
  activity: CometActivity,
  read: (direction: Horizontal) => CometSightline,
) {
  const { sigma, weights } = comaProfile(activity)
  const center = horizontalToEnu(head)
  const bearing = head.azimuthDeg * DEG
  const c = Math.cos(bearing),
    s = Math.sin(bearing)
  const horizontal = Math.cos(head.altitudeDeg * DEG)
  let total = 0,
    received = 0,
    skySum = 0,
    openArea = 0,
    area = 0,
    best = 0
  for (let i = 0; i < apertures.length; ++i) {
    const radius = apertures[i]! * activity.comaDiameterDeg
    // Integrate each normalized radial Gaussian analytically. The artist's
    // jets and arcs average to zero on a full ring and are omitted here.
    const flux = weights.reduce(
      (sum, w, j) => sum - w * Math.expm1(-0.5 * (radius / sigma[j]!) ** 2),
      0,
    )
    const cap = 4 * Math.PI * Math.sin(0.5 * radius * DEG) ** 2
    const sampleArea = (cap - area) / spokes
    const sampleFlux = (flux - total) / spokes
    // Evaluate halfway in solid angle using a local tangent basis. The
    // samples are paired across the center, rotating the pattern per ring.
    const z = 1 - (area + cap) / (4 * Math.PI)
    const radial = Math.sqrt(1 - z * z)
    for (let j = 0; j < spokes; j++) {
      const theta = (j + 0.5 + i * 0.61803398875) * ((2 * Math.PI) / spokes)
      const right = radial * Math.cos(theta),
        up = radial * Math.sin(theta)
      const sample = read(
        enuToHorizontal({
          x: center.x * z + right * c - up * center.z * s,
          y: center.y * z - right * s - up * center.z * c,
          z: center.z * z + up * horizontal,
        }),
      )
      if (sample.skyMag === null) continue
      openArea += sampleArea
      skySum += sampleArea * luminance(sample.skyMag)
      received += sampleFlux * sample.totalTransmission
    }
    total = flux
    area = cap
    if (openArea > 0) {
      const threshold = thresholdLux(skySum / openArea, area)
      best = Math.max(best, (received * activity.comaFlux * ZERO_LUX) / threshold)
    }
    // A live selection can prepare the next whole sky tick one ring per
    // frame. Only the final return carries a result, in the original order.
    yield
  }
  const comaTransmission = Math.min(1, received / total)
  // Coarse study labels for the strongest centered aperture. Four times
  // threshold is a display convention, never a detection probability.
  const contrast: CometVisibility['contrast'] = !comaTransmission
    ? 'obscured'
    : best < 1
      ? 'difficult'
      : best < 4
        ? 'faint'
        : 'prominent'
  return {
    comaTransmission,
    receivedMagnitude:
      comaTransmission > 0 ? activity.magnitude - 2.5 * Math.log10(comaTransmission) : null,
    contrast,
  }
}

/** On-demand, camera-independent assessment. The probe describes the
 * foreground along a requested ray, without estimating tail brightness. */
export function assessComet(input: CometVisibilityInput): CometVisibility | null {
  const work = cometAssessment(input)
  let result = work.next()
  while (!result.done) result = work.next()
  return result.value
}

export function* cometAssessment(
  input: Omit<CometVisibilityInput, 'probe'> & { probe?: Horizontal },
): Generator<void, CometVisibility | null> {
  const { id, site, skyUtcMs, appearanceUtcMs, conditions, weather, terrain, probe } = input
  const apparition = cometCatalog.find((a) => a.id === id)
  if (!apparition || !covers(apparition, skyUtcMs)) return null
  const activity = activityAt(id, appearanceUtcMs)
  if (!activity) return null
  const sky = observeAt({ site, epochUtcMs: skyUtcMs }, 0)
  const position = cometPosition(apparition, sky)
  if (!position) return null
  const env = environment(sky, { ...conditions, atmosphere: 2, ...(weather && { weather }) })
  const read = sightlines(env, terrain)
  const head = read(position)
  return {
    skyUtcMs,
    appearanceUtcMs,
    head,
    probe: probe ? read(probe) : head,
    magnitude: activity.magnitude,
    comaDiameterDeg: activity.comaDiameterDeg,
    ...(yield* measureComa(position, activity, read)),
  }
}
