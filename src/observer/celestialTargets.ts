import { constellationAt } from '../astronomy/constellations'
import type { CometId } from '../astronomy/comets/catalog'
import { cometDirectory, cometMatches, type CometDetails } from './cometTargets'
import { normalizeName, type SkyIdentities } from '../astronomy/identities'
import {
  DEG,
  eciToEquatorial,
  enuToHorizontal,
  horizontalToEnu,
  rotate,
  unrotate,
  type Horizontal,
} from '../astronomy/frames'
import { displayPlanets } from '../astronomy/planets'
import { type Environment, luminance, stellarLimit } from '../simulation/visibility/environment'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import { cloudDirection, cloudExtinctionMag } from '../simulation/clouds/direct'
import { chanceLabel } from './flightVisibility'
import { lunarReadings } from './lunarReadings'
import type { DiskPresentation } from './diskPresentation'
import { solarDiameterDeg } from './diskScale'
import { magnitude as mag, decimal } from './measurements'
import type { StarPreferences } from './useStars'
import { separation, skyProjection } from './celestialGeometry'
import type { View } from './view'

export interface SkyChoice {
  readonly id: string
  readonly enlarged?: boolean
  readonly kind:
    'star' | 'constellation' | 'moon' | 'planet' | 'sun' | 'radiant' | 'galactic' | 'comet'
  readonly comet?: CometId
  readonly cometReadings?: readonly (readonly [string, string])[]
  readonly group: string
  readonly name: string
  readonly subtitle: string
  readonly status: string
  readonly azimuthDeg: number | null
  readonly altitudeDeg: number | null
  readonly canCenter: boolean
  readonly canFrame: boolean
  readonly code: string | null
  readonly constellation: string
  readonly distanceDeg: number | null
  readonly details: readonly (readonly [string, string])[]
}

export interface Target extends SkyChoice {
  readonly lunarNote?: string
  readonly cometDetails?: CometDetails
  readonly position: Horizontal | null
  readonly visible: boolean
  readonly vertices: readonly Horizontal[]
}

export interface SkyContext {
  ids: SkyIdentities
  env: Environment
  active: boolean
  display: StarPreferences
  view: View
  aspect: number
  blocked: (p: Horizontal) => boolean
  comets?: ReturnType<typeof cometDirectory>
  drawingHeight?: number
}

export function regionAt(env: Environment, p: Horizontal) {
  return constellationAt(unrotate(horizontalToEnu(p), env.sky.eciToEnu))
}

const degrees = (v: number) => v.toFixed(2) + '°'
const labels = {
  star: 'Stars',
  constellation: 'Constellations',
  planet: 'Solar system',
  moon: 'Solar system',
  sun: 'Solar system',
  galactic: 'Milky Way',
  radiant: 'Shower',
}

// A point's display margin is independent of the observer sensitivity and
// manual magnitude override. Keep this in step with stars.vert.glsl.
export function appearanceMargin(
  env: Environment,
  p: Horizontal,
  magnitude: number,
  detailed: boolean,
  cloudLoss = env.clouds && p.altitudeDeg >= 0
    ? cloudExtinctionMag(
        env.clouds.optics.depth(cloudDirection(horizontalToEnu(p)), env.clouds.utcMs),
      )
    : 0,
) {
  const limit = stellarLimit(luminance(env.sample(p).skyMag)) + 0.2
  return (
    limit -
    magnitude -
    extinctionMag(p.altitudeDeg, env.conditions.extinction) -
    cloudLoss +
    (detailed ? 0.52 : 0)
  )
}

// The camera can move at display rate while a sky snapshot changes only
// once per simulated second. Never recompute orbits on a drag or label pass.
export function skyTargets(context: SkyContext) {
  const { ids, env, active, display, blocked, view, aspect } = context
  const comets = context.comets ?? cometDirectory(env, blocked)
  const { sky, moon, conditions } = env
  const { shower, radiant } = sky
  const guide = shower.guide
  const source = active ? guide.streamLabel : guide.calendarLabel
  function bodies() {
    return displayPlanets(sky)
  }
  const entries = new Map<string, Target>()
  function resolve(id: string): Target | null {
    const known = entries.get(id)
    if (known) return known
    if (id.startsWith('comet:')) {
      const comet = comets.resolve(id, view, aspect, context.drawingHeight ?? 800)
      if (comet) entries.set(id, comet)
      return comet
    }
    let kind: SkyChoice['kind'],
      name: string,
      subtitle: string,
      position: Horizontal | null,
      hidden = ''
    let magnitude: number | undefined, code: string | undefined
    let lunarNote: string | undefined
    const details: [string, string][] = []
    let vertices: Horizontal[] = []
    if (id.startsWith('star:')) {
      const star = ids.byHip.get(Number(id.slice(5)))
      if (!star) return null
      kind = 'star'
      name = star.name
      subtitle =
        [star.designation !== name ? star.designation : null, 'HIP ' + star.hip]
          .filter((text) => text && text !== name)
          .join(' · ') || 'Catalog star'
      code = star.code
      position = enuToHorizontal(rotate(star.direction, sky.eciToEnu))
      magnitude = star.magnitude
      details.push(['Catalog V', mag(magnitude)])
      if (star.bv !== null) details.push(['B−V', mag(star.bv)])
    } else if (id.startsWith('constellation:')) {
      const figure = ids.byCode.get(id.slice(14))
      if (!figure) return null
      kind = 'constellation'
      code = figure.code
      name = figure.name
      subtitle = 'Constellation · ' + code
      vertices = figure.vertices.map((v) => enuToHorizontal(rotate(v.direction, sky.eciToEnu)))
      position = enuToHorizontal(rotate(figure.direction, sky.eciToEnu))
      details.push(
        ['Figure stars', String(vertices.length)],
        ['Above horizon', String(vertices.filter((v) => v.altitudeDeg >= 0).length)],
      )
    } else if (id.startsWith('planet:')) {
      const p = bodies().find((p) => 'planet:' + p.name === id)
      if (!p) return null
      kind = 'planet'
      name = p.name
      position = p
      magnitude = p.magnitude
      subtitle = 'Planet'
      if (!display.planets) hidden = 'Planets hidden'
      details.push(
        ['Apparent V', mag(magnitude)],
        ['Distance from Earth', decimal(p.distanceKm / 1e6, 2) + ' million km'],
        ['Illuminated', (p.fraction * 100).toFixed(1) + '%'],
        ['Angular diameter', (p.diameterDeg * 3600).toFixed(1) + '″'],
        ['Phase angle', degrees(p.phaseDeg)],
      )
    } else if (id === 'moon') {
      kind = 'moon'
      name = 'Moon'
      const reading = lunarReadings(env)
      subtitle = reading.subtitle
      lunarNote = reading.note
      position = moon
      if (!conditions.moonlight) hidden = 'Moonlight disabled'
      details.push(
        ...reading.details,
        ['Distance', decimal(moon.distanceKm) + ' km'],
        ['Angular diameter', moon.diameterDeg.toFixed(3) + '°'],
      )
    } else if (id === 'sun') {
      kind = 'sun'
      name = 'Sun'
      subtitle = 'Solar system'
      position = sky.sun
      if (!conditions.sunlight) hidden = 'Sunlight disabled'
      details.push(['Angular diameter', solarDiameterDeg(sky).toFixed(3) + '°'])
    } else if (id === 'galactic' || id === 'anticenter') {
      kind = 'galactic'
      name = id === 'galactic' ? 'Galactic center' : 'Galactic anticenter'
      subtitle = 'Milky Way · ' + (id === 'galactic' ? '0°' : '180°') + ' longitude'
      const sign = id === 'galactic' ? 1 : -1
      const { x, y, z } = sky.galacticToEnu[0]
      position = enuToHorizontal({ x: sign * x, y: sign * y, z: sign * z })
      if (!display.milkyWay) hidden = 'Milky Way hidden'
    } else if (id === 'radiant') {
      kind = 'radiant'
      name = shower.singular + ' radiant'
      subtitle = source + (active ? ' · Mean stream' : ' · Calendar guide')
      position = radiant
    } else return null
    const region = code ? ids.byCode.get(code) : position ? regionAt(env, position) : null
    let status =
      kind === 'radiant' && !active && !guide.calendar
        ? 'Calendar guide unavailable'
        : 'Out of season'
    let visible = false,
      canCenter = false,
      canFrame = false
    if (position) {
      const { altitudeDeg: alt } = position
      const clouds = env.clouds
      const loss =
        clouds && alt >= 0 && magnitude !== undefined
          ? cloudExtinctionMag(
              clouds.optics.depth(cloudDirection(horizontalToEnu(position)), clouds.utcMs),
            )
          : 0
      let pass: number | undefined
      if (
        clouds &&
        alt >= 0 &&
        !hidden &&
        (kind === 'sun' || kind === 'moon' || magnitude !== undefined)
      ) {
        pass = kind === 'sun' ? clouds.sun : kind === 'moon' ? clouds.moon : 10 ** (-0.4 * loss)
        details.push(['Through clouds', chanceLabel(pass)])
      }
      const screen = skyProjection(view, position, aspect)
      const inside = !!screen && Math.abs(screen.x) <= 1 && Math.abs(screen.y) <= 1
      canCenter = alt >= 0
      visible = canCenter && !hidden
      status = inside ? 'In view' : 'Above horizon'
      if (alt < 0) status = (-alt).toFixed(1) + '° below horizon'
      else if (hidden) status = hidden
      else if (blocked(position)) {
        status = 'Behind landscape'
        visible = false
      } else if (magnitude !== undefined) {
        const margin = appearanceMargin(
          env,
          position,
          magnitude,
          display.appearance === 'detailed',
          loss,
        )
        if (conditions.moonlight && separation(position, moon) < moon.diameterDeg / 2) {
          status = 'Behind Moon'
          visible = false
        } else if (
          conditions.sunlight &&
          separation(position, sky.sun) < solarDiameterDeg(sky) / 2
        ) {
          status = 'Behind Sun'
          visible = false
        } else if (margin <= -0.72 && loss > 0 && margin + loss > -0.72) {
          status = 'Hidden by clouds'
          visible = false
        } else if (margin < 0.3) {
          status = 'Difficult to see'
          visible = margin > -0.72
        }
      } else if (pass !== undefined && pass < 0.95) {
        visible = pass > 1e-8
        status = visible ? 'Partly obscured by clouds' : 'Hidden by clouds'
      }
      if (kind === 'constellation') {
        const above = vertices.filter((p) => p.altitudeDeg >= 0)
        const clear = above.filter((p) => !blocked(p))
        canFrame = above.length > 0
        if (!canFrame) status = 'Below horizon'
        else if (!clear.length) status = 'Behind landscape'
        else if (clear.length !== vertices.length) status = 'Partly visible'
        if (!canFrame) canCenter = false
        visible = clear.length > 0
      }
      if (magnitude !== undefined && alt >= 0) {
        const totalLoss = extinctionMag(alt, conditions.extinction) + loss
        details.splice(
          1,
          0,
          ['Received V', mag(magnitude + totalLoss)],
          ['Extinction', decimal(totalLoss, 2) + ' mag'],
        )
      }
      if (radiant && kind !== 'radiant')
        details.push(['Radiant model', source + (active ? ' stream' : ' calendar')])
      const eq = eciToEquatorial(unrotate(horizontalToEnu(position), sky.eciToEnu))
      details.push(
        ['Right ascension', decimal(eq.raDeg / 15, 3) + ' h'],
        ['Declination', degrees(eq.decDeg)],
      )
    }
    const target: Target = {
      ...(lunarNote && { lunarNote }),
      id,
      name,
      kind,
      group: labels[kind],
      subtitle,
      status,
      canCenter,
      canFrame,
      code: region?.code ?? null,
      constellation: region?.name ?? '',
      details,
      position,
      visible,
      vertices,
      azimuthDeg: position?.azimuthDeg ?? null,
      altitudeDeg: position?.altitudeDeg ?? null,
      distanceDeg: position && radiant && kind !== 'radiant' ? separation(position, radiant) : null,
    }
    entries.set(id, target)
    return target
  }
  const bodyIds = () => [...bodies().map((p) => 'planet:' + p.name), 'moon', 'sun']
  function results(query: string): SkyChoice[] {
    const text = normalizeName(query)
    if (!text && query.trim()) return []
    const found: SkyChoice[] = []
    const seen = new Set<string>()
    function include(id: string, group?: string, aboveOnly = false) {
      if (seen.has(id)) return
      const t = resolve(id)
      if (!t || (aboveOnly && !t.canCenter)) return
      found.push(group ? { ...t, group } : t)
      seen.add(id)
    }
    if (!text) {
      if (radiant)
        for (const id of [
          'radiant',
          'constellation:' + guide.constellation,
          ...guide.stars.map((hip) => 'star:' + hip),
        ])
          include(id, active ? 'Active shower' : 'Shower guide')
      for (const id of bodyIds()) include(id, 'Solar system', true)
      for (const comet of cometMatches(text, sky.utcMs)) include(comet.key)
      for (const id of ['galactic', 'anticenter']) include(id, 'Milky Way', true)
      for (const star of ids.stars
        .filter((s) => s.proper && s.magnitude <= 2 && rotate(s.direction, sky.eciToEnu).z >= 0)
        .sort((a, b) => a.magnitude - b.magnitude)) {
        if (found.filter((t) => t.group === 'Bright stars').length >= 6) break
        if (resolve('star:' + star.hip)?.visible) include('star:' + star.hip, 'Bright stars')
      }
    } else {
      for (const id of ['radiant', ...bodyIds(), 'galactic', 'anticenter']) {
        const obj = resolve(id)!
        const aliases =
          id === 'radiant'
            ? [shower.name, shower.id, 'Radiant', source]
            : obj.kind === 'galactic'
              ? ['Milky Way']
              : id === 'moon'
                ? ['Luna', ...(env.eclipse ? ['Lunar eclipse', 'Eclipse', obj.subtitle] : [])]
                : []
        if ([obj.name, ...aliases].some((name) => normalizeName(name).startsWith(text))) include(id)
      }
      for (const comet of cometMatches(text, sky.utcMs)) include(comet.key)
      for (const item of ids.search(query))
        include(item.kind === 'star' ? 'star:' + item.hip : 'constellation:' + item.code)
      // Exact matches should precede longer names, e.g. Gemini before Geminids.
      const exact = found.findIndex(
        (r) =>
          normalizeName(r.name) === text ||
          (r.kind === 'constellation' && r.code?.toLowerCase() === text),
      )
      if (exact > 0) found.unshift(...found.splice(exact, 1))
    }
    return found
  }
  return { resolve, results, bodyIds, comets }
}

// Keep the physical directory intact so a deliberate selection can release
// the added radius. Only annotate what the observer can see on this screen.
export function displayedTargets(
  directory: ReturnType<typeof skyTargets> | null,
  env: Environment | null,
  disks?: DiskPresentation | null,
): ReturnType<typeof skyTargets> | null {
  if (!directory || !env || !disks || (disks.moonFactor <= 1 && disks.sunFactor <= 1))
    return directory
  const resolve = (id: string) => {
    const target = directory.resolve(id)
    if (!target?.visible || !target.position) return target
    if (id === 'moon' || id === 'sun') {
      const factor = id === 'moon' ? disks.moonFactor : disks.sunFactor
      return factor > 1.001 ? { ...target, enlarged: true } : target
    }
    if (target.kind !== 'star' && target.kind !== 'planet' && target.kind !== 'comet') return target
    if (disks.moonFactor > 1 && separation(target.position, env.moon) * DEG < disks.moonRadius)
      return { ...target, visible: false, status: 'Covered by enlarged Moon' }
    if (disks.sunFactor > 1 && separation(target.position, env.sky.sun) * DEG < disks.sunRadius)
      return { ...target, visible: false, status: 'Covered by enlarged Sun' }
    return target
  }
  return {
    ...directory,
    resolve,
    results: (query) =>
      directory.results(query).map((item) => {
        const shown = resolve(item.id)
        return shown && shown.status !== item.status ? { ...item, status: shown.status } : item
      }),
  }
}
