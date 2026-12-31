import { DEG, type Horizontal } from '../astronomy/frames'
import { displayPlanets } from '../astronomy/planets'
import type { Terrain } from '../landscapes/obstruction'
import type { Environment } from '../simulation/visibility/environment'
import { separation } from './celestialGeometry'
import {
  angularGain,
  diskSightlines,
  enhancedGain,
  enhancedScale,
  eyeDistancePx,
  smoothFraction,
  solarDiameterDeg,
  type Sightline,
} from './diskScale'

export { solarDiameterDeg }

// Only the presentation layer consumes these values. Keep the physical
// radii in illumination for sky brightness, weather, extinction and terrain.
export interface DiskPresentation {
  readonly sunFactor: number
  readonly moonFactor: number
  readonly sunRadius: number
  readonly moonRadius: number
  readonly glare: number
}
export const noDisks: DiskPresentation = {
  sunFactor: 1,
  moonFactor: 1,
  sunRadius: 0,
  moonRadius: 0,
  glare: 0,
}

export interface DiskFrame {
  env: Environment
  terrain: Terrain | null
  planets: boolean
  fov: number
  height: number
}
type Selection = { id: string; position: Horizontal }
type Clearances = ReturnType<typeof diskSightlines>

export function screenDistance() {
  return typeof screen === 'undefined' ? 0 : eyeDistancePx(screen.width, screen.height)
}

// The guard for a selected point is independent of the physical guards.
// Its short transition may reveal a star, but never enlarges a disk beyond
// the available room at the current terrain or planetary alignment.
function pointWeight(line: Sightline, selected: Selection | null) {
  if (!selected) return 1
  const gap = separation(line, selected.position) - line.diameterDeg / 2
  return smoothFraction(gap / (6 * line.diameterDeg))
}

export function createDiskPresenter() {
  let cache:
    | {
        sky: Environment['sky']
        terrain: Terrain | null
        planets: boolean
        solar: boolean
        lunar: boolean
        lines: Clearances
      }
    | undefined
  let previousId: string | null = null
  let start = -Infinity
  let sun = 1,
    moon = 1,
    fromSun = 1,
    fromMoon = 1
  let moving = false
  function sample(
    frame: DiskFrame,
    eyePx: number,
    selected: Selection | null = null,
    now = 0,
    reduceMotion = true,
  ): DiskPresentation {
    const { env, terrain, planets, fov, height } = frame
    const {
      sky,
      conditions: { sunlight: solar, moonlight: lunar },
    } = env
    const diameter = solarDiameterDeg(sky)
    const sunRadius = solar ? (diameter * DEG) / 2 : 0
    const moonRadius = lunar ? (env.moon.diameterDeg * DEG) / 2 : 0
    const gain = eyePx > 0 ? enhancedGain(fov, height, eyePx) : 1
    if (gain === 1 || (!solar && !lunar)) {
      moving = false
      previousId = null
      start = -Infinity
      sun = moon = 1
      return { ...noDisks, sunRadius, moonRadius }
    }
    if (
      !cache ||
      cache.sky !== sky ||
      cache.terrain !== terrain ||
      cache.planets !== planets ||
      cache.solar !== solar ||
      cache.lunar !== lunar
    ) {
      const lines = diskSightlines(
        { ...sky.sun, diameterDeg: diameter },
        env.moon,
        terrain,
        planets ? displayPlanets(sky) : [],
        solar,
        lunar,
      )
      cache = { sky, terrain, planets, solar, lunar, lines }
    }
    const { lines } = cache
    const targetSun = solar ? pointWeight(lines.sun, selected) : 1
    const targetMoon = lunar ? pointWeight(lines.moon, selected) : 1
    const id = selected?.id ?? null
    if (previousId !== id) {
      previousId = id
      start = now
      fromSun = sun
      fromMoon = moon
    }
    if (reduceMotion) start = -Infinity
    const t = smoothFraction((now - start) / 220)
    sun = fromSun + (targetSun - fromSun) * t
    moon = fromMoon + (targetMoon - fromMoon) * t
    moving = t < 1 && (sun !== targetSun || moon !== targetMoon)
    const sunScale = solar ? 1 + (enhancedScale(lines.sun, gain) - 1) * sun : 1
    const moonScale = lunar ? 1 + (enhancedScale(lines.moon, gain) - 1) * moon : 1
    const sunFactor = angularGain(diameter, sunScale)
    const moonFactor = angularGain(env.moon.diameterDeg, moonScale)
    return {
      sunFactor,
      moonFactor,
      sunRadius: sunRadius * sunFactor,
      moonRadius: moonRadius * moonFactor,
      glare: smoothFraction((sunScale - 1) / 1.5),
    }
  }
  return {
    sample,
    get moving() {
      return moving
    },
  }
}
