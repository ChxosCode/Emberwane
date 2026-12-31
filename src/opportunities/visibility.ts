import { horizontalToEnu, type Horizontal } from '../astronomy/frames'
import { terrainBlocks, type Terrain } from '../landscapes/obstruction'
import { skyDirection } from '../observer/celestialGeometry'
import { cloudDirection } from '../simulation/clouds/direct'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import {
  defaultConditions,
  environment,
  luminance,
  stellarLimit,
  type Environment,
  type SkyLight,
} from '../simulation/visibility/environment'
import type { Candidate, DiscoveryRequest, Sample, Target, Visibility } from './types'

function skyline(target: Target, terrain?: Terrain | null): Visibility {
  const covered = (p: Horizontal) => p.altitudeDeg < 0 || (!!terrain && terrainBlocks(terrain, p))
  const center = covered(target)
  const { name, radiusDeg, azimuthDeg, altitudeDeg } = target
  // A ridge can cut the disk even when the center is clear. Sample its
  // four limbs without inferring an exact visible area or crescent shape.
  if (radiusDeg && (name === 'Moon' || name === 'Sun')) {
    const disk = { azimuth: azimuthDeg, altitude: altitudeDeg, fov: 2 * radiusDeg }
    for (const [x, y] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const) {
      if (covered(skyDirection(disk, x, y, 1)) !== center) return 'limited'
    }
  }
  return center ? 'blocked' : 'clear'
}

function cloudPass({ clouds }: Environment, target: Target) {
  if (!clouds) return 1
  // Use the integrated disk for the two resolved sources. The other
  // directions use the same direct ray as the live sky's object finder.
  if (target.name === 'Moon') return clouds.moon
  if (target.name === 'Sun') return clouds.sun
  return clouds.optics.ray(cloudDirection(horizontalToEnu(target)), clouds.utcMs)
}

export function obstructed(target: Target, sample: Sample, request: DiscoveryRequest) {
  if (skyline(target, request.terrain) !== 'clear') return true
  if (!request.conditions?.weather) return false
  return cloudPass(environment(sample.sky, request.conditions), target) < 0.95
}

function glare(sky: SkyLight) {
  if (sky.auroraFraction > 0.5) return 'The aurora'
  if (sky.artificialFraction > 0.5) return 'Light pollution'
  if (sky.moonFraction > 0.5) return 'Moonlight'
  return 'The bright sky'
}

/** A different time cannot restore a disabled layer. */
export function hiddenLayers(
  { family, targets }: Candidate,
  { layers, conditions }: DiscoveryRequest,
) {
  const hidden: string[] = []
  if (conditions?.sunlight === false && (family === 'twilight' || family === 'geography'))
    hidden.push('Sunlight is off in this sky.')
  if (conditions?.moonlight === false && targets.some((target) => target.name === 'Moon'))
    hidden.push('Moonlight is off in this sky.')
  if (layers?.planets === false && (family === 'planets' || family === 'moon-planet'))
    hidden.push('Planets are hidden.')
  if (layers?.milkyWay === false && family === 'milky-way') hidden.push('The Milky Way is hidden.')
  if (layers?.meteors === false && family === 'meteors') hidden.push('Meteor flights are off.')
  return hidden
}

/** Evaluate a single opening. A visibility report never changes its natural score. */
export function assessConditions(
  candidate: Candidate,
  sample: Sample,
  request: DiscoveryRequest,
): { visibility: Visibility; warnings: string[] } {
  const { family, targets } = candidate
  const { conditions, terrain, landscapeId } = request
  const env = conditions ? environment(sample.sky, conditions) : sample.light
  const { extinction } = env.conditions
  const warnings = new Set<string>()
  let blocked = false
  function hide(message: string) {
    warnings.add(message)
    blocked = true
  }

  if (landscapeId && landscapeId !== 'open-sky' && !terrain)
    warnings.add('The landscape mask is unavailable. Terrain clearance is unknown.')
  hiddenLayers(candidate, request).forEach(hide)

  for (const target of targets) {
    const { name, altitudeDeg, magnitude } = target
    const label =
      name === 'Moon' || name === 'Sun' || name === 'Galactic center'
        ? 'the ' + name
        : magnitude === undefined
          ? 'this part of the sky'
          : name
    const horizon = skyline(target, terrain)
    if (horizon === 'blocked') {
      hide('The horizon or landscape blocks ' + label + '.')
      continue
    }
    if (horizon === 'limited') warnings.add('The skyline cuts across ' + label + '.')
    const pass = cloudPass(env, target)
    if (pass <= 1e-8) {
      hide('Clouds hide ' + label + '.')
      continue
    }
    const airLoss = extinctionMag(altitudeDeg, extinction)
    const haze = airLoss - extinctionMag(altitudeDeg, defaultConditions.extinction)
    if (magnitude !== undefined && family !== 'comets') {
      // Natural display thresholds from celestialTargets.appearanceMargin.
      // Manual observer limits and sensitivity affect reports only.
      const sky = env.sample(target)
      const limit = stellarLimit(luminance(sky.skyMag)) + 0.2
      const margin = limit - magnitude - airLoss + 2.5 * Math.log10(pass)
      if (margin < 0.3) {
        const reason = pass < 0.95 ? 'Cloud cover' : haze > 0.3 ? 'Haze' : glare(sky)
        if (margin <= -0.72) hide(reason + ' hides ' + label + '.')
        else warnings.add(reason + ' makes ' + label + ' difficult to see.')
      }
      continue
    }
    if (pass < 0.95) warnings.add('Clouds partly obscure ' + label + '.')
    if (family === 'dark' || family === 'milky-way' || family === 'meteors') {
      const sky = env.sample(target)
      // The renderer fades out the Galactic layer from 20.4 to 16.9.
      // A bright meteor can still cross a field washed out by skyglow.
      const minimum = family === 'milky-way' ? 20.4 : family === 'dark' ? 20 : 18.5
      if (family === 'milky-way' && sky.skyMag <= 16.9)
        hide(glare(sky) + ' washes out the Milky Way.')
      else if (sky.skyMag < minimum)
        warnings.add(glare(sky) + ' reduces contrast in this part of the sky.')
      if (haze > 0.3) warnings.add('Haze dims faint details in this direction.')
    }
  }
  return {
    visibility: blocked ? 'blocked' : warnings.size ? 'limited' : 'clear',
    warnings: [...warnings],
  }
}
