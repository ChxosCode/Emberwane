import { shallowReactive } from 'vue'
import { createScenario, openingAt, type Scenario } from '../scenarios'
import { isScenarioStart } from '../scenarios/time'
import type { Travel, Destination } from '../exploration/places'
import { openingLayers } from './scenarioActivation'
import { prepareScenarioCoverage, type PreparedCoverage } from './scenarioCoverage'
import { resolveClouds } from '../simulation/clouds/config'
import type { Terrain } from './terrain'
import type { AuthoredSky } from './authoredSky'
import type { Configuration } from './skyProtocol'
import type { View } from './view'
import { massForStream, streamForWindow } from '../exploration/seasons'
import { showerRegistry } from '../simulation/showers'
import { sameSettings } from './sameSettings'

type Renderer = Parameters<ReturnType<typeof openingLayers>['paint']>[0]
type Frame = ReturnType<typeof openingLayers>
export type TravelFrame = {
  frame: Frame
  config: Configuration
  coverage: PreparedCoverage | undefined
  goToNow: boolean
}
export type TravelSession = {
  initial: Travel
  source: Scenario
  terrain: Terrain
  authored: AuthoredSky
  view: View
  paint: (layer: Frame, renderer: Renderer) => void
  present: (paint: (renderer: Renderer) => void) => void
  commit: (value: TravelFrame) => void
  close: (resumeTurn: boolean) => void
}

/** The preview borrows a rendering surface, never the working observation.
 * Rapid scrubs replace the pending instant before the next animation frame.
 * Only Keep can allocate a separate numerical worker or change live state. */
export function createTravelEditor(begin: () => TravelSession | undefined, invalidate: () => void) {
  let session: TravelSession | undefined
  let candidate: Travel | undefined
  let request: AbortController | undefined
  let prepared: Frame | undefined

  function open(editor: 'time' | 'location', destination?: Destination) {
    if (session) return
    session = begin()
    if (!session) return
    ui.destination = destination
    ui.initial = session.initial
    ui.editor = editor
    ui.error = ''
  }
  function preview(value: Travel) {
    if (!session) return
    request?.abort()
    ui.busy = false
    ui.error = ''
    candidate = value
    prepared = undefined
    invalidate()
  }
  function finish(resumeTurn: boolean) {
    request?.abort()
    request = undefined
    const previous = session
    session = undefined
    candidate = undefined
    prepared = undefined
    ui.editor = null
    ui.initial = null
    ui.destination = undefined
    ui.busy = false
    ui.error = ''
    previous?.close(resumeTurn)
  }
  function target(s: TravelSession, { place, site, utcMs }: Travel) {
    if (!isScenarioStart(Math.floor(utcMs))) throw new RangeError('Outside the observing range')
    const { sky, presentation, meteors, aurora, clouds } = s.source
    const from = showerRegistry.get(sky.shower.id, sky.shower.version)
    const exploration =
      sameSettings(s.initial.site, site) && sameSettings(s.initial.place, place)
        ? sky.exploration
        : {
            name: place.name,
            zone: place.zone,
            activity: sky.exploration?.activity ?? ('fixed' as const),
          }
    const stream = exploration?.activity === 'seasonal' ? streamForWindow(utcMs) : from
    const result = createScenario({
      ...(meteors && { meteors }),
      ...(aurora && { aurora }),
      ...(clouds && { clouds }),
      sky: {
        ...sky,
        site,
        ...(exploration && { exploration }),
        shower: { id: stream.id, version: stream.version },
        minimumMg: massForStream(from, stream, sky.minimumMg),
      },
      presentation,
      opening: openingAt(utcMs, s.view, s.source.opening.rate),
    })
    if (!result.ok) throw Error(result.issues[0]?.message)
    const weather = resolveClouds(clouds, sky.epochUtcMs, site.elevationM)
    const config: Configuration = {
      site,
      terrain: s.terrain,
      shower: result.resolved.shower,
      seed: sky.seed,
      model: sky.model,
      structure: sky.structure,
      profile: sky.profile,
      excluded: s.authored.excluded,
    }
    return { config, result, weather }
  }
  function draw(renderer: Renderer) {
    if (!session || !candidate) return false
    if (!prepared) {
      try {
        const { result, weather } = target(session, candidate)
        prepared = openingLayers(
          result,
          session.terrain,
          session.authored,
          weather,
          undefined,
          'scrub',
        )
      } catch {
        ui.error = 'Preview unavailable. Check the location and time, or cancel to return.'
        candidate = undefined
        return false
      }
    }
    session.paint(prepared, renderer)
    return true
  }
  async function keep(destination: Travel | 'now') {
    const s = session
    if (!s || ui.busy) return
    // This is a one-time return to the device clock at the selected site.
    // Only switch transport after a frame at the requested instant succeeds.
    const goToNow = destination === 'now'
    const value = goToNow ? { ...s.initial, utcMs: Date.now() } : destination
    if (!goToNow && sameSettings(s.initial, value)) return finish(true)
    const token = new AbortController()
    request = token
    ui.busy = true
    ui.error = ''
    try {
      const { config, result, weather } = target(s, value)
      const coverage =
        config.model !== 'empirical' && s.source.presentation.flights
          ? await prepareScenarioCoverage(
              config,
              value.utcMs,
              result.scenario.sky.minimumMg,
              token.signal,
            )
          : undefined
      token.signal.throwIfAborted()
      const frame = openingLayers(result, s.terrain, s.authored, weather, coverage)
      s.present((renderer) => s.paint(frame, renderer))
      token.signal.throwIfAborted()
      s.commit({ frame, config, coverage, goToNow })
      finish(false)
    } catch {
      if (token.signal.aborted) return
      ui.error = 'Could not prepare that sky. Try again or cancel to keep your observation.'
      ui.busy = false
    }
  }
  const ui = shallowReactive({
    editor: null as 'time' | 'location' | null,
    initial: null as Travel | null,
    destination: undefined as Destination | undefined,
    busy: false,
    error: '',
    open,
    preview,
    keep,
    cancel: () => finish(true),
  })
  return { ui, draw }
}
