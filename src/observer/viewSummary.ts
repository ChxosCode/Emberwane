import type { SkySnapshot } from '../astronomy/observation'
import { elapsedTime } from './playback'
import { wrap, type View } from './view'
import type { FlightInspection } from './useFlightInspection'
import { compassDirection, fieldDirection } from './activityReadings'
import { flightSource, flightSubject } from './flightReadings'
import type { Recovery } from './useRecovery'
import type { Environment } from '../simulation/visibility/environment'
import type { SkyChoice } from './celestialTargets'
import type { ReadingRow, ReadingSection } from './readingSummary'
import { decimal, magnitude } from './measurements'
import { horizontalToEnu } from '../astronomy/frames'
import { cloudDirection } from '../simulation/clouds/direct'
import { chanceLabel } from './flightVisibility'
import { eventForActive } from '../astronomy/lunarEclipse'
import { localCircumstances } from '../astronomy/lunarVisibility'
import { lunarStage, eclipseCue, umbralArea } from './lunarReadings'

type SkyContext = {
  camera: Readonly<View>
  center: string
  selected: Pick<
    SkyChoice,
    'name' | 'kind' | 'azimuthDeg' | 'altitudeDeg' | 'status' | 'cometReadings' | 'enlarged'
  > | null
  sky: Pick<SkySnapshot, 'shower' | 'radiant' | 'sun' | 'exploration'> | null
  optics:
    | (Pick<Environment, 'zenith' | 'moon' | 'conditions' | 'clouds'> &
        Partial<Pick<Environment, 'eclipse' | 'sky'>>)
    | null
  flights: boolean
  entries: boolean
}

export const skyAngles = (azimuth: number, altitude: number) =>
  wrap(Number(azimuth.toFixed(1))).toFixed(1) + '° azimuth · ' + altitude.toFixed(1) + '° altitude'

/** Read the camera direction and selection independently. Selecting a result
 * in Find in sky leaves the pointing alone until Center or Frame is used. */
export function describeSky({
  camera,
  center,
  selected,
  sky,
  optics,
  flights,
  entries,
}: SkyContext): ReadingSection {
  const direction = compassDirection(wrap(camera.azimuth)).toLowerCase()
  const region = sky && center ? ' toward ' + center : ''
  const pointing =
    camera.altitude === 90
      ? 'Looking straight up' + region + '.'
      : 'Facing ' +
        direction +
        region +
        (camera.altitude === 0
          ? ' at the horizon.'
          : ', ' + Number(camera.altitude.toFixed(2)) + '° above the horizon.')
  if (!sky) return { title: 'Fictional demo shower', summary: pointing, rows: [] }
  const { shower, radiant } = sky
  const enabled = flights || entries
  const layer = !enabled
    ? 'Meteor layers are off.'
    : !radiant
      ? sky.exploration?.activity === 'seasonal'
        ? 'No supported showers are active on this date.'
        : shower.name + ' are out of season.'
      : shower.singular + (flights ? ' flights are on.' : ' entry markers are on.')
  const rows: ReadingRow[] = []
  if (selected) {
    const status =
      selected.status === 'Above horizon' && selected.kind !== 'constellation'
        ? 'Above horizon · Outside the camera view'
        : selected.status
    rows.push(['Selected object', selected.name + ' · ' + status])
    if (selected.enlarged)
      rows.push(['Display scale', 'Enhanced · Angular measurements stay at astronomical scale'])
    if (selected.azimuthDeg !== null && selected.altitudeDeg !== null)
      rows.push([
        selected.kind === 'comet' ? 'Head position' : 'Object position',
        skyAngles(selected.azimuthDeg, selected.altitudeDeg),
      ])
    if (selected.cometReadings) rows.push(...selected.cometReadings)
  }
  if (enabled && (radiant || sky.exploration?.activity !== 'seasonal'))
    rows.push([
      shower.singular + ' radiant',
      radiant
        ? skyAngles(radiant.azimuthDeg, radiant.altitudeDeg) +
          (radiant.altitudeDeg < 0 ? ' · Below horizon' : '')
        : 'Out of season',
    ])
  if (optics) {
    const { zenith, moon, conditions } = optics
    if (optics.clouds && camera.altitude >= 0) {
      const ray = cloudDirection(
        horizontalToEnu({ azimuthDeg: camera.azimuth, altitudeDeg: camera.altitude }),
      )
      const pass = optics.clouds.optics.ray(ray, optics.clouds.utcMs)
      rows.push(['Cloud transmission at center', chanceLabel(pass) + ' of direct light'])
    }
    rows.push(
      ['Sky at zenith', decimal(zenith.skyMag, 1, true) + ' mag/arcsec²'],
      [
        'Stellar limit',
        magnitude(zenith.limit, 1) + ' mag' + (conditions.limit !== null ? ' · Manual' : ''),
      ],
      ['Extinction', decimal(conditions.extinction, 2, true) + ' mag/airmass'],
      [
        'Sun altitude',
        sky.sun.altitudeDeg.toFixed(1) + '°' + (conditions.sunlight ? '' : ' · Forced night'),
      ],
      [
        'Moon altitude',
        moon.altitudeDeg.toFixed(1) +
          '° · ' +
          (optics.eclipse
            ? lunarStage(optics.eclipse)
            : Math.round(moon.fraction * 100) + '% lit') +
          (conditions.moonlight ? '' : ' · Moonlight off'),
      ],
    )
    if (optics.eclipse) {
      rows.push([
        'In Earth’s umbra',
        umbralArea(optics.eclipse.coverage) + (moon.altitudeDeg < 0 ? ' · Moon below horizon' : ''),
      ])
      if (optics.sky) {
        const event = eventForActive(optics.eclipse)
        const local = localCircumstances(event, optics.sky.site)
        rows.push(['Local eclipse', eclipseCue(event, optics.eclipse.utcMs, local).cue])
      }
    }
  }
  return { title: 'Sky orientation', summary: pointing + ' ' + layer, rows }
}

interface ObserverState {
  guided?: import('../simulation/arrivals/controls').MeteorControls | undefined
  landscapeName?: string
  sky: Pick<SkySnapshot, 'site' | 'utcMs' | 'shower' | 'exploration'> | null
  camera: Readonly<View>
  playing: boolean
  held?: boolean
  speed: number
  elapsed: number
  entriesEnabled: boolean
  referenceAzimuth: number
  inspection: Pick<
    FlightInspection,
    | 'inspecting'
    | 'selected'
    | 'flightsEnabled'
    | 'skyModel'
    | 'current'
    | 'paths'
    | 'utcMs'
    | 'trainMode'
    | 'recoveryMode'
    | 'trialStatus'
    | 'enhanced'
    | 'active'
    | 'selectedBranch'
    | 'appliedThermal'
    | 'thermalPreview'
  >
  endMs: number | null
  recovery: Pick<Recovery, 'slot' | 'target' | 'configured' | 'history'>
}

/** Take an explicit snapshot for Help. No animation-loop subscriptions or new samples. */
export function describeView({
  sky,
  landscapeName,
  camera,
  playing,
  held,
  speed,
  elapsed,
  entriesEnabled,
  referenceAzimuth,
  guided,
  inspection: ui,
  endMs,
  recovery,
}: ObserverState) {
  const rows: ReadingRow[] = []
  let stamp: string
  const degrees = (v: number) => Number(v.toFixed(2)) + '°'
  const name = (id: string) => id.charAt(0).toUpperCase() + id.slice(1)
  if (sky) {
    const utc = new Date(ui.inspecting ? ui.utcMs : sky.utcMs).toISOString()
    stamp = utc.slice(0, 10) + ' ' + utc.slice(11, 23) + ' UTC'
    const layers = []
    if (entriesEnabled && !ui.inspecting) layers.push('entry markers')
    if (ui.flightsEnabled) layers.push('flights')
    if (ui.flightsEnabled && ui.paths && !ui.recoveryMode) layers.push('flight paths')
    rows.push(
      [
        'Site',
        degrees(sky.site.latitudeDeg) +
          ' latitude, ' +
          degrees(sky.site.longitudeDeg) +
          ' longitude',
      ],
      [
        sky.exploration?.activity === 'seasonal' ? 'Seasonal meteors' : sky.shower.name,
        layers.length ? layers.join(', ') : 'Layers off',
      ],
    )
    if (sky.exploration)
      rows.push([
        'Local clock',
        sky.exploration.name +
          ' · ' +
          new Intl.DateTimeFormat('en-GB', {
            timeZone: sky.exploration.zone,
            dateStyle: 'medium',
            timeStyle: 'long',
          }).format(new Date(utc)),
      ])
    if (landscapeName) rows.push(['Landscape', landscapeName + ' · illustrative'])
    if (guided && (ui.flightsEnabled || ui.inspecting)) {
      rows.push(
        [
          'Meteor display',
          guided.brightness === 1 ? 'Natural brightness' : guided.brightness + '× display gain',
        ],
        ['Activity', guided.activity + '% of the seasonal rate'],
        [
          'Fireball frequency',
          ['Natural', 'Occasional', 'More frequent', 'Frequent'][guided.fireballs]!,
        ],
      )
      if (guided.originalSeed !== undefined) rows.push(['Meteor pattern', 'Regenerated'])
    } else if (ui.flightsEnabled || ui.inspecting) {
      rows.push(
        ['Sky model', name(ui.skyModel)],
        ['Reference field', fieldDirection(referenceAzimuth)],
        [
          'Meteor display',
          ui.enhanced ? 'Enhanced · 40× display gain' : 'Natural · 1× display gain',
        ],
      )
    }
    if (!guided && ui.selected) rows.push(['Entry', ui.selected.id])
    if (!guided && ui.inspecting) {
      rows.push(
        ['Flight model', name(ui.current)],
        ['Applied result', flightSource(ui)],
        ['Measurement scope', ui.trainMode || ui.recoveryMode ? 'Entire event' : flightSubject(ui)],
        ['Experiment calculation', name(ui.trialStatus)],
      )
      if (endMs !== null && (ui.trainMode || ui.recoveryMode)) {
        const offset = Math.round(ui.utcMs - endMs) / 1000
        rows.push([
          ui.trainMode ? 'Train age' : 'Recovery time',
          offset === 0
            ? 'At flight end'
            : Math.abs(offset).toFixed(3) +
              ' s ' +
              (offset < 0 ? 'before' : 'after') +
              ' flight end',
        ])
      }
      if (ui.recoveryMode) {
        const { hip, magnitude } = recovery.target
        if (recovery.history) {
          const { mode, gaze } = recovery.configured
          rows.push(
            ['Applied response', name(mode) + ' · illustrative'],
            [
              'Recovery gaze',
              degrees(gaze.azimuthDeg) + ' AZ · ' + degrees(gaze.altitudeDeg) + ' ALT · fixed',
            ],
          )
        }
        rows.push(
          ['Observer', recovery.slot],
          ['Target', hip === null ? 'Test star, ' + magnitude + ' mag' : 'HIP ' + hip],
        )
      }
    }
  } else {
    stamp = elapsedTime(elapsed) + ' elapsed'
    rows.push(['Sky', 'Fictional demo shower'])
  }
  rows.push(
    ['Playback', (held ? 'Time held' : playing ? 'Playing' : 'Paused') + ' · ' + speed + '×'],
    ['Azimuth', degrees(wrap(Number(camera.azimuth.toFixed(2))))],
    ['Altitude', degrees(camera.altitude)],
    ['Field of view', degrees(camera.fov)],
  )
  return { stamp, context: rows }
}
