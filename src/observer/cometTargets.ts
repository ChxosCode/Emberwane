import { KM_PER_AU } from 'astronomy-engine'
import { constellationOf } from '../astronomy/constellations'
import { normalizeName } from '../astronomy/identities'
import {
  cometCatalog,
  cometPosition,
  covers,
  type Apparition,
  type CometId,
} from '../astronomy/comets'
import { activityAt, type CometActivity } from '../astronomy/comets/activity'
import { comaProfile } from '../astronomy/comets/coma'
import { assessComet, type CometVisibility } from '../astronomy/comets/visibility'
import { tailAt, tailPoints, type CometMaps } from '../astronomy/comets/tail'
import type { Horizontal } from '../astronomy/frames'
import type { Terrain } from '../landscapes/obstruction'
import type { Environment } from '../simulation/visibility/environment'
import { skyProjection } from './celestialGeometry'
import type { Target } from './celestialTargets'
import { chanceLabel } from './flightVisibility'
import { decimal, magnitude } from './measurements'
import type { View } from './view'

const history: Record<CometId, string> = {
  'hale-bopp': 'In 1997 observers saw two distinct tails, pale dust and a narrow blue ion stream.',
  mcnaught:
    'In January 2007 observers in the Southern Hemisphere traced a broad dust fan after the head set.',
  neowise:
    'In July 2020 observers followed NEOWISE from dawn into the evening sky. Its dust formed two curved bands.',
}

const date = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const dates = (a: Apparition) =>
  date.format(a.startUtcMs) + ' – ' + date.format(a.untilUtcMs - 1) + ' UTC'
const archive = cometCatalog.map((a) => ({
  ...a,
  key: 'comet:' + a.id,
  title: a.designation + ' · ' + new Date(a.perihelionUtcMs).getUTCFullYear(),
  keys: [a.name, a.designation, ...a.aliases, ...a.name.split('-')].map(normalizeName),
}))

export function cometMatches(text: string, utcMs: number) {
  if (!text) return archive.filter((a) => covers(a, utcMs))
  if (text === 'comet' || text === 'comets') return archive
  const query = text.replace(/^comet|comet$/g, '')
  return archive.filter((a) => a.keys.some((alias) => alias.startsWith(query)))
}

const obstruction = {
  horizon: 'Head below horizon',
  terrain: 'Head behind landscape',
  moon: 'Head behind Moon',
  sun: 'Head behind Sun',
  none: '',
}
const contrast = {
  difficult: 'Difficult to distinguish',
  faint: 'Faint',
  prominent: 'Prominent',
  obscured: 'Obscured',
}

// The contrast *assessment* is independent of camera settings. Picking
// also needs a lit center. Approximate the central green response of the
// integrated coma at the displayed angular pixel scale, including twilight.
function litComa(reading: CometVisibility, a: CometActivity, height: number, fov: number) {
  const { head } = reading
  if (head.skyMag === null || head.totalTransmission <= 0) return false
  const { sigma, weights } = comaProfile(a)
  const pixel = ((360 / Math.PI) * Math.tan((fov * Math.PI) / 360)) / Math.max(1, height)
  const density =
    a.comaFlux *
    weights.reduce((n, w, i) => n + w / (2 * Math.PI * (sigma[i]! ** 2 + 0.29 * pixel * pixel)), 0)
  const received = density * head.totalTransmission
  const ratio = (received * 10 ** (0.4 * head.skyMag)) / 12960000
  const peak = Math.sqrt(0.023 * received) * 2 ** (-0.21 * Math.max(0, 20.4 - head.skyMag))
  return ratio > 0.003 && peak > 0.012
}

// A directory is scoped to the current environment, terrain and map pair.
// Lazy computation avoids numerical coma assessment on ordinary sky draws.
// Cache sightlines across camera moves and leave viewport checks to resolve.
export function cometDirectory(
  env: Environment,
  blocked: (p: Horizontal) => boolean,
  terrain?: Terrain | null,
  maps?: CometMaps | null,
) {
  const utcMs = env.sky.utcMs
  const active = archive.find((a) => covers(a, utcMs))
  const head = active ? cometPosition(active, env.sky) : null
  let assessment: CometVisibility | undefined
  let tail: readonly Horizontal[] | undefined
  function resolve(id: string, view: View, aspect: number, height: number): Target | null {
    const a = archive.find((apparition) => apparition.key === id)
    if (!a) return null
    const details: [string, string][] = []
    const cometReadings: [string, string][] = [['Comet designation', a.designation]]
    const standard = {
      id,
      kind: 'comet' as const,
      comet: a.id,
      name: a.name,
      group: 'Comets',
      cometReadings,
      subtitle: a.title,
      details,
      distanceDeg: null,
    }
    const addHistory = () =>
      details.push(
        ['Modeled dates', dates(a)],
        ['Perihelion', date.format(a.perihelionUtcMs) + ' UTC'],
        ['Closest to Earth', date.format(a.closestUtcMs) + ' UTC'],
        ['Historical view', history[a.id]],
        ['Position model', 'JPL Horizons · ' + a.solution],
        ['Appearance', 'Illustrated dust and plasma'],
      )
    if (!head || a !== active) {
      addHistory()
      return {
        ...standard,
        status: 'Outside modeled dates · ' + dates(a),
        position: null,
        visible: false,
        vertices: [],
        azimuthDeg: null,
        altitudeDeg: null,
        code: null,
        constellation: '',
        canCenter: false,
        canFrame: false,
      }
    }
    const weatherUtc = env.clouds?.utcMs ?? utcMs
    const time = covers(a, weatherUtc) ? weatherUtc : utcMs
    const visibility = (assessment ??= assessComet({
      id: a.id,
      site: env.sky.site,
      skyUtcMs: time,
      appearanceUtcMs: time,
      conditions: env.conditions,
      weather: env.clouds?.weather ?? null,
      terrain: terrain ?? null,
      probe: head,
    })!)
    const region = constellationOf(head)
    const center = visibility.head
    const activity = activityAt(a.id, time)!
    const visible = !blocked(head) && litComa(visibility, activity, height, view.fov)
    const inside = (p: Horizontal) => {
      const q = skyProjection(view, p, aspect)
      return !!q && Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1
    }
    let status = obstruction[center.obstruction]
    if (!status && blocked(head)) status = 'Head behind landscape'
    if (!status && (center.cloudTransmission ?? 1) < 0.95)
      status = visible ? 'Head partly covered by clouds' : 'Head obscured by clouds'
    if (!status && visibility.contrast === 'difficult')
      status = (center.skyMag ?? 22) < 15 ? 'Bright sky · Difficult to see' : 'Difficult to see'
    if (!status) status = inside(head) ? 'In view' : 'Above horizon'
    // Tail framing is the alternative to Center when the head is lost.
    // A cropped tail may still occupy the current view with its head offscreen.
    const points =
      (!visible || !inside(head)) && maps ? (tail ??= tailPoints(maps, head, env, blocked)) : []
    const inView = points.some(inside)
    const vertices = visible && !inView ? [] : points
    if (vertices.length) {
      if (visible) status = 'Head outside view'
      status += ' · ' + (inView ? 'Tail in view' : 'Tail above horizon')
    }
    details.push(
      ['Estimated coma', magnitude(visibility.magnitude) + ' mag'],
      [
        'Received coma',
        visibility.receivedMagnitude === null
          ? 'Blocked'
          : magnitude(visibility.receivedMagnitude) + ' mag',
      ],
      ['Coma contrast', contrast[visibility.contrast]],
    )
    cometReadings.push(['Head constellation', region.name], ...details)
    details.push(['Coma diameter', decimal(visibility.comaDiameterDeg * 60, 1) + '′'])
    if (center.airLossMag !== null)
      details.push(['Air extinction', decimal(center.airLossMag, 2) + ' mag'])
    if (center.cloudTransmission !== null && env.clouds)
      details.push(['Head through clouds', chanceLabel(center.cloudTransmission)])
    details.push(
      ['Right ascension', decimal(head.raDeg / 15, 3) + ' h'],
      ['Declination', decimal(head.decDeg, 2) + '°'],
      ['Earth distance', decimal(head.distanceKm / KM_PER_AU, 3) + ' au'],
      ['Sun distance', decimal(head.heliocentricKm / KM_PER_AU, 3) + ' au'],
      ['Solar elongation', decimal(head.elongationDeg, 2) + '°'],
      ['Estimate date', date.format(time) + ' UTC'],
      [
        'Brightness model',
        activity.evidence === 'constrained'
          ? 'Visual report within five days'
          : 'No nearby visual report',
      ],
    )
    addHistory()
    return {
      ...standard,
      position: head,
      visible,
      vertices,
      status,
      code: region.code,
      constellation: region.name,
      azimuthDeg: head.azimuthDeg,
      altitudeDeg: head.altitudeDeg,
      canCenter: head.altitudeDeg >= 0,
      canFrame: vertices.length > 0,
    }
  }
  return {
    id: active?.key,
    head,
    resolve,
    hitTail: (p: Horizontal) => !!(maps && head && tailAt(maps, head, env, blocked, p)),
  }
}
