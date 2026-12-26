// On-demand measurements use the exact observation clock and the catalog
// already loaded for this sky. No sample depends on FOV or render quality.
import {
  DEG,
  enuToHorizontal,
  horizontalToEnu,
  type Horizontal,
} from '../../../src/astronomy/frames'
import { equatorialToHorizontal, observeAt } from '../../../src/astronomy/observation'
import { lunarAt } from '../../../src/astronomy/lunar'
import { planetsAt } from '../../../src/astronomy/planets'
import { magnitude } from '../../../src/astronomy/vector'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import { separation, skyProjection } from '../../../src/observer/celestialGeometry'
import { extinctionMag, transmission } from '../../../src/simulation/visibility/atmosphere'
import {
  cloudDirection,
  cloudExtinctionMag,
  createCloudOptics,
  type DiskReading,
} from '../../../src/simulation/clouds/direct'
import type { Ray } from '../../../src/simulation/clouds/weather'
import { resolveField } from './morphology'
import { site } from './scenes'
import type { useCloudStudy } from './study'

const namedStars = {
  Castor: 36850,
  Pollux: 37826,
  Sirius: 32349,
  Procyon: 37279,
  Betelgeuse: 27989,
  Rigel: 24436,
  Capella: 24608,
  Polaris: 11767,
  Vega: 91262,
}
export const directTargets = {
  center: 'Camera center',
  sun: 'Sun',
  moon: 'Moon',
  Mercury: 'Mercury',
  Venus: 'Venus',
  Mars: 'Mars',
  Jupiter: 'Jupiter',
  Saturn: 'Saturn',
  ...(Object.fromEntries(Object.keys(namedStars).map((k) => [k, k])) as Record<
    keyof typeof namedStars,
    string
  >),
  catalog: 'Other HIP star',
} as const
export type DirectTarget = keyof typeof directTargets
type Study = Pick<
  ReturnType<typeof useCloudStudy>,
  'scene' | 'utcMs' | 'view' | 'settings' | 'terrain' | 'conditions' | 'starCatalog'
>
interface Target {
  direction: Horizontal
  label: string
  magnitude?: number
}
export function defaultTarget(sceneId: string): DirectTarget {
  switch (sceneId) {
    case 'CL45':
    case 'CL23':
      return 'sun'
    case 'CL44':
    case 'CL27':
      return 'moon'
    case 'CL36':
      return 'Castor'
    default:
      return 'center'
  }
}
function targetAt(study: Study, key: DirectTarget, hip?: number) {
  const sky = observeAt({ site: site(study.scene), epochUtcMs: study.utcMs }, 0)
  const moon = lunarAt(sky)
  function resolve(): Target {
    const label = directTargets[key]
    if (key === 'center')
      return {
        label,
        direction: { azimuthDeg: study.view.azimuth, altitudeDeg: study.view.altitude },
      }
    if (key === 'moon' || key === 'sun')
      return { label, direction: key === 'moon' ? moon : sky.sun }
    const planet =
      Object.hasOwn(namedStars, key) || key === 'catalog'
        ? null
        : planetsAt(sky).find((p) => p.name === key)
    if (planet) return { label, direction: planet, magnitude: planet.magnitude }
    const id = key === 'catalog' ? hip : namedStars[key as keyof typeof namedStars]
    const star = study.starCatalog().find((t) => t.hip === id)
    if (!star) throw new RangeError('Enter a HIP number from this sky’s star catalog.')
    return {
      label: key === 'catalog' ? 'HIP ' + star.hip : label + ' · HIP ' + star.hip,
      direction: equatorialToHorizontal(star, sky.eciToEnu),
      magnitude: star.magnitude,
    }
  }
  return { sky, moon, ...resolve() }
}

export interface DirectReading {
  utc: number
  direction: Horizontal
  label: string
  status: string
  inView: boolean
  transmission: number | null
  extinctionMag: number | null
  air: number | null
  total: number | null
  clearMagnitude: number | null
  receivedMagnitude: number | null
  disk: DiskReading | null
}

export function directReading(
  study: Study,
  key: DirectTarget,
  hip?: number,
  aspect = 1,
): DirectReading {
  const { sky, moon, direction, label, magnitude: sourceMag } = targetAt(study, key, hip)
  const utc = study.utcMs
  const conditions = study.conditions()
  const screen = skyProjection(study.view, direction, aspect)
  const reading: DirectReading = {
    utc,
    direction,
    label,
    status: '',
    inView: !!screen && Math.abs(screen.x) <= 1 && Math.abs(screen.y) <= 1,
    transmission: null,
    extinctionMag: null,
    air: null,
    total: null,
    clearMagnitude: null,
    receivedMagnitude: null,
    disk: null,
  }
  const finish = (status: string) => {
    reading.status = status
    return reading
  }
  const solarRadius = Math.asin(695700 / magnitude(sky.sunEciKm))
  const lunarRadius = (moon.diameterDeg * DEG) / 2
  const radius = key === 'sun' ? solarRadius : key === 'moon' ? lunarRadius : 0
  if (direction.altitudeDeg < -radius / DEG) return finish('Below horizon')
  if (key === 'sun' && !conditions.sunlight) return finish('Sunlight disabled')
  if (key === 'moon' && !conditions.moonlight) return finish('Moonlight disabled')
  const hidden = (p: Horizontal) => !!study.terrain && terrainBlocks(study.terrain, p)
  const k = conditions.extinction
  const d = cloudDirection(horizontalToEnu(direction))
  const optics = createCloudOptics(resolveField(study.settings, 'left'))
  if (radius) {
    const asHorizontal = (r: Ray) => enuToHorizontal({ x: r.x, y: -r.z, z: r.y })
    const disk = optics.disk(d, utc, radius, {
      ...(key === 'moon' && { sun: cloudDirection(moon.sunDirectionEnu) }),
      blocked: (r) => hidden(asHorizontal(r)),
      air: (r) => transmission(extinctionMag(Math.asin(r.y) / DEG, k)),
    })
    reading.disk = disk
    if (!disk.visibleFraction) return finish('Behind horizon or landscape')
    if (!disk.hasLight) return finish('No illuminated disk sampled')
    reading.transmission = disk.mean
    reading.extinctionMag = disk.extinctionMag
    reading.air = disk.air
    reading.total = disk.total
    if (disk.partial) return finish('Uneven cloud cover')
    if (disk.visibleFraction < 1) return finish('Partly behind the skyline')
  } else {
    if (hidden(direction)) return finish('Behind landscape')
    if (sourceMag !== undefined) {
      if (conditions.moonlight && separation(moon, direction) < lunarRadius / DEG)
        return finish('Behind Moon')
      if (conditions.sunlight && separation(sky.sun, direction) < solarRadius / DEG)
        return finish('Behind Sun')
    }
    const tau = optics.depth(d, utc)
    const loss = extinctionMag(direction.altitudeDeg, k)
    reading.transmission = Math.exp(-tau)
    reading.extinctionMag = cloudExtinctionMag(tau)
    reading.air = transmission(loss)
    reading.total = reading.air * reading.transmission
    if (sourceMag !== undefined) {
      reading.clearMagnitude = sourceMag + loss
      reading.receivedMagnitude = reading.clearMagnitude + reading.extinctionMag
    }
  }
  if (reading.transmission < 0.01) return finish('Under 1% through clouds')
  if (reading.transmission < 0.99995) return finish('Dimmed by clouds')
  return finish('Clear sightline')
}
