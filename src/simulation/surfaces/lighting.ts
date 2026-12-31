import {
  DEG,
  horizontalToEnu,
  enuToHorizontal,
  wrapDegrees,
  type Horizontal,
} from '../../astronomy/frames'
import { dot, magnitude, type Vec3 } from '../../astronomy/vector'
import { neutralColor, redden } from '../emission'
import type { FlashField } from '../illumination/types'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { luminance, ZERO_LUX, type Environment } from '../visibility/environment'
import { evaluateSky, projectSky } from './harmonics'
import { materials } from './materials'
import type {
  SurfaceBeam,
  SurfaceColor,
  SurfaceLight,
  SurfaceReading,
  SurfaceSettings,
} from './types'

export function surfaceNormal({
  tiltDeg,
  azimuthDeg,
}: Pick<SurfaceSettings, 'tiltDeg' | 'azimuthDeg'>): Vec3 {
  if (!(Number.isFinite(azimuthDeg) && tiltDeg >= 0 && tiltDeg <= 90))
    throw new RangeError('Invalid surface orientation')
  if (!tiltDeg) return { x: 0, y: 0, z: 1 }
  return horizontalToEnu({ azimuthDeg: wrapDegrees(azimuthDeg), altitudeDeg: 90 - tiltDeg })
}

/** Sum each visible branch on the receiving plane before any grouping.
 * A negative incidence cosine cannot cancel another beam. */
export function directLight(beams: readonly SurfaceBeam[], normal: Vec3): SurfaceColor {
  let r = 0,
    g = 0,
    b = 0,
    total = 0
  for (const s of beams) {
    if (s.blocked) continue
    const e = s.normalLux * Math.max(0, dot(s.direction, normal))
    r += e * s.color[0]
    g += e * s.color[1]
    b += e * s.color[2]
    total += e
  }
  return [r, g, b, total]
}

function incidence(beams: readonly SurfaceBeam[], n: Vec3) {
  let x = 0,
    y = 0,
    z = 0
  for (const s of beams) {
    if (s.blocked) continue
    x += s.direction.x * s.normalLux
    y += s.direction.y * s.normalLux
    z += s.direction.z * s.normalLux
  }
  const length = Math.hypot(x, y, z)
  return length ? Math.acos(Math.max(-1, Math.min(1, dot(n, { x, y, z }) / length))) / DEG : null
}

// The 4E sky already includes scattered sunlight and moonlight. Add the
// direct disks separately, using the site's existing phase and distance
// data and an approximate V magnitude before the local beam extinction.
export function surfaceDisks(env: Environment) {
  const { conditions, sky, moon } = env
  const sources: SurfaceBeam[] = []
  function add(d: Horizontal, mag: number, visible: number) {
    const loss = extinctionMag(d.altitudeDeg, conditions.extinction)
    sources.push({
      direction: horizontalToEnu(d),
      normalLux: ZERO_LUX * 10 ** (-0.4 * mag) * transmission(loss) * visible,
      color: redden(neutralColor, loss),
      blocked: false,
    })
  }
  const distanceAu = magnitude(sky.sunEciKm) / 149597870.7
  if (conditions.sunlight && sky.sun.altitudeDeg > 0)
    add(sky.sun, -26.74 + 5 * Math.log10(distanceAu), env.clouds?.sun ?? 1)
  if (conditions.moonlight && moon.altitudeDeg > 0) {
    const phase = moon.phaseDeg * DEG
    const mag =
      -12.717 +
      1.49 * phase +
      0.0431 * phase ** 4 +
      5 * Math.log10((distanceAu * moon.distanceKm) / 385000.6)
    // The beam is conditional on the remaining light. The whole-disk
    // eclipse attenuation belongs here exactly once.
    add(moon, mag, env.eclipseLight * (env.clouds?.moonBeam ?? 1))
  }
  return sources
}

function ambientSky(env: Environment) {
  const width = 72,
    height = 37
  const rgba = new Float32Array(4 * width * height)
  let i = 0
  for (let j = 0; j < height; j++) {
    const altitudeDeg = 90 * (j / (height - 1)) ** 2
    for (let x = 0; x < width; x++) {
      const sky = env.sample({ azimuthDeg: (x * 360) / width, altitudeDeg })
      const l = luminance(sky.skyMag)
      rgba[i++] = l
      rgba[i++] = l
      rgba[i++] = l
      rgba[i++] = l
    }
  }
  return projectSky({ rgba, width, height, gain: 1 })
}

/** Cache the background per immutable observing snapshot. Local obstructions
 * are evaluated on each beam so a new mask never invalidates an angular grid. */
export function createSurfaceModel() {
  let previous: Environment | undefined
  let ambient: Float32Array
  let direct: SurfaceBeam[]
  const up = { x: 0, y: 0, z: 1 }
  function lighting(
    beams: readonly SurfaceBeam[],
    field: FlashField | null,
    env: Environment,
    blocked?: (dir: Horizontal) => boolean,
  ): SurfaceLight {
    if (previous !== env) {
      ambient = ambientSky(env)
      direct = surfaceDisks(env)
      previous = env
    }
    const daylight = blocked
      ? direct.map((b) => ({ ...b, blocked: blocked(enuToHorizontal(b.direction)) }))
      : direct
    const baselineLux = evaluateSky(ambient, up)[3] + directLight(daylight, up)[3]
    return {
      beams,
      scattered: field ? projectSky(field) : new Float32Array(ambient.length),
      ambient,
      daylight,
      baselineLux,
    }
  }
  return { lighting }
}

/** Lambertian V-equivalent reference surface. The diagnostic rendering
 * mode and sky gain have no role in the physical measurements. */
export function measureSurface(light: SurfaceLight, settings: SurfaceSettings): SurfaceReading {
  const { reflectance, skyExposure } = settings
  if (!(
    reflectance >= 0 &&
    reflectance <= 1 &&
    skyExposure >= 0 &&
    skyExposure <= 1 &&
    Object.hasOwn(materials, settings.material)
  ))
    throw new RangeError('Invalid diffuse material or sky exposure')
  const n = surfaceNormal(settings)
  const direct = directLight(light.beams, n)
  const sky = evaluateSky(light.scattered, n)
  const directLux = direct[3],
    scatteredLux = skyExposure * sky[3]
  const addedLux = directLux + scatteredLux
  const baselineLux =
    directLight(light.daylight, n)[3] + skyExposure * evaluateSky(light.ambient, n)[3]
  const totalLux = baselineLux + addedLux
  const addedCdM2 = (reflectance * addedLux) / Math.PI
  // Keep an independent scalar luminance. Material tints are illustrative
  // broadband RGB, not a second multiplier on photometric reflectance.
  const { tint } = materials[settings.material]
  const r = tint[0] * (direct[0] + skyExposure * sky[0])
  const g = tint[1] * (direct[1] + skyExposure * sky[1])
  const b = tint[2] * (direct[2] + skyExposure * sky[2])
  const y = 0.21263900587151027 * r + 0.715168678767756 * g + 0.07219231536073371 * b
  const scale = y > 1e-6 * addedLux ? addedCdM2 / y : 0
  return {
    directLux,
    scatteredLux,
    addedLux,
    baselineLux,
    totalLux,
    reflectedCdM2: (reflectance * totalLux) / Math.PI,
    addedCdM2,
    incidenceDeg: incidence(light.beams, n),
    addedColor: scale
      ? [r * scale, g * scale, b * scale, addedCdM2]
      : [addedCdM2, addedCdM2, addedCdM2, addedCdM2],
  }
}
