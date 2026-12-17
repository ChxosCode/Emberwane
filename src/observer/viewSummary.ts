import type { SkySnapshot } from '../astronomy/observation'
import { elapsedTime } from './playback'
import { wrap, type View } from './view'
import type { FlightInspection } from './useFlightInspection'
import type { Recovery } from './useRecovery'

export type ViewSummary = readonly (readonly [label: string, value: string])[]

interface ObserverState {
  landscapeName?: string
  sky: Pick<SkySnapshot, 'site' | 'utcMs' | 'shower'> | null
  camera: Readonly<View>
  playing: boolean
  speed: number
  elapsed: number
  entriesEnabled: boolean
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
  >
  endMs: number | null
  recovery: Pick<Recovery, 'slot' | 'target'>
}

/** Take an explicit snapshot for Help. No animation-loop subscriptions or new samples. */
export function describeView({
  sky,
  landscapeName,
  camera,
  playing,
  speed,
  elapsed,
  entriesEnabled,
  inspection: ui,
  endMs,
  recovery,
}: ObserverState): ViewSummary {
  const rows: [string, string][] = []
  const degrees = (v: number) => Number(v.toFixed(2)) + '°'
  const name = (id: string) => id.charAt(0).toUpperCase() + id.slice(1)
  if (sky) {
    const utc = new Date(ui.inspecting ? ui.utcMs : sky.utcMs).toISOString()
    const layers = []
    if (entriesEnabled && !ui.inspecting) layers.push('entry markers')
    if (ui.flightsEnabled) layers.push('flights')
    if (ui.flightsEnabled && ui.paths && !ui.recoveryMode) layers.push('flight paths')
    rows.push(
      ['UTC', utc.slice(0, 10) + ' ' + utc.slice(11, 23)],
      [
        'Site',
        degrees(sky.site.latitudeDeg) +
          ' latitude, ' +
          degrees(sky.site.longitudeDeg) +
          ' longitude',
      ],
      [sky.shower.name, layers.length ? layers.join(', ') : 'Layers off'],
    )
    if (landscapeName) rows.push(['Landscape', landscapeName + ' · illustrative'])
    if (ui.flightsEnabled) rows.push(['Sky model', name(ui.skyModel)])
    if (ui.selected) rows.push(['Entry', ui.selected.id])
    if (ui.inspecting) {
      rows.push(
        ['Flight model', name(ui.current)],
        ['Experiment calculation', name(ui.trialStatus)],
      )
      if (endMs !== null && (ui.trainMode || ui.recoveryMode)) {
        const offset = (ui.utcMs - endMs) / 1000
        rows.push([
          ui.trainMode ? 'Train age' : 'Recovery time',
          Math.abs(offset).toFixed(3) + ' s ' + (offset < 0 ? 'before' : 'after') + ' flight end',
        ])
      }
      if (ui.recoveryMode) {
        const { hip, magnitude } = recovery.target
        rows.push(
          ['Observer', recovery.slot],
          ['Target', hip === null ? 'Test star, ' + magnitude + ' mag' : 'HIP ' + hip],
        )
      }
    }
  } else rows.push(['Sky', 'Fictional demo shower'], ['Elapsed time', elapsedTime(elapsed)])
  rows.push(
    ['Playback', (playing ? 'Playing' : 'Paused') + ' · ' + speed + '×'],
    ['Azimuth', degrees(wrap(Number(camera.azimuth.toFixed(2))))],
    ['Altitude', degrees(camera.altitude)],
    ['Field of view', degrees(camera.fov)],
  )
  return rows
}
