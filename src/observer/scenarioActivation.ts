import { withMeteorControls, meteorControls } from '../simulation/arrivals/controls'
import { observingConditions } from '../simulation/visibility/environment'
import { firstInstant } from './observationTime'
import { astronomyTick } from './astronomyTick'
import { streamForWindow, massForStream } from '../exploration/seasons'
import { observeAt } from '../astronomy/observation'
import type { PreviewRect, View } from './view'
import type { MotionSolution } from '../simulation/solutions'
import type { LandscapeId } from '../landscapes/registry'
import { auroraScience } from '../simulation/aurora/config'
import type { AuroraDisplay } from '../renderer/aurora'
import type { createRenderer } from '../renderer/renderer'
import {
  GraphicsError,
  LandscapeAllocationError,
  loadLandscape,
  panoramaSource,
  releaseLandscape,
  type InstalledLandscape,
  type LandscapeQuality,
  type LoadTerrain,
} from '../renderer/skyAssets'
import type { Scenario, ScenarioIssue, ScenarioResult } from '../scenarios'
import { defaultAppearance } from '../simulation/appearance'
import { compileEmission, emissionProfiles } from '../simulation/emission'
import { resolveDefaults } from '../simulation/showers'
import { environment } from '../simulation/visibility/environment'
import { createEntryView, streamSky } from './entries'
import type { ObservationBookmark } from './examples'
import { prepareAuthored, composeFlights, type AuthoredSky } from './authoredSky'
import { createObservationLighting } from './landscape'
import { prepareWeather, weatherLight } from './observationWeather'
import { resolveClouds } from '../simulation/clouds/config'
import type { Weather } from '../simulation/clouds/weather'
import { createFlightView } from './flights'
import { prepareScenarioCoverage, type PreparedCoverage } from './scenarioCoverage'
import type { Configuration } from './skyProtocol'
import { obstructionFor, type Terrain } from './terrain'
import { noDisks, type DiskFrame, type DiskPresentation } from './diskPresentation'

export type ActivationResult =
  | { readonly ok: true; readonly scenario: Scenario }
  | {
      readonly ok: false
      readonly reason: 'invalid'
      readonly message?: string
      readonly issues: readonly ScenarioIssue[]
    }
  | {
      readonly ok: false
      readonly reason: 'unavailable' | 'canceled' | 'failed' | 'incompatible'
      readonly message: string
    }

export type Destination = Extract<ScenarioResult, { ok: true }>
type Renderer = Pick<
  Awaited<ReturnType<typeof createRenderer>>,
  'setView' | 'setWeather' | 'setDiskPresentation' | 'setSceneTime' | 'setGuides' | 'render'
>

// A named opening can be in a different season from its private working
// cursor. Bind the solver to the requested instant without altering the file.
function atOpening(destination: Destination): Destination {
  const { scenario, resolved } = destination
  const { sky } = scenario
  if (sky.exploration?.activity !== 'seasonal') return destination
  const shower = withMeteorControls(streamForWindow(resolved.openingUtcMs), sky.meteorControls)
  if (shower.id === resolved.shower.id) return destination
  return {
    ...destination,
    scenario: {
      ...scenario,
      sky: {
        ...sky,
        shower: { id: shower.id, version: shower.version },
        minimumMg: massForStream(resolved.shower, shower, sky.minimumMg),
      },
    },
    resolved: { ...resolved, shower },
  }
}

/** Compute the opening from the resolved inputs without changing the active
 * observer, its worker or its private visit. Reuse these queries after the draw. */
export function openingLayers(
  destination: Destination,
  terrain: Terrain,
  authored: AuthoredSky,
  weather: Weather | null,
  coverage?: PreparedCoverage,
  purpose: 'opening' | 'scrub' = 'opening',
) {
  const { scenario, resolved } = atOpening(destination)
  const { sky, presentation, opening } = scenario
  const { shower, openingUtcMs: utcMs } = resolved
  const { site, epochUtcMs, model, seed, minimumMg, profile, structure } = sky
  const { entries, flights, enhanced, spectral, optics, paths } = presentation
  const observation = { epochUtcMs, site, ...(sky.exploration && { exploration: sky.exploration }) }
  const earliestUtcMs = Math.min(epochUtcMs, utcMs)
  const controls: ObservationBookmark = {
    observation,
    authored,
    utcMs,
    earliestUtcMs,
    shower,
    seed,
    model,
    minimumMg,
    profile,
    structure,
    ...(sky.atmosphere && { atmosphere: sky.atmosphere }),
    ...(sky.lunarEclipses && { lunarEclipses: sky.lunarEclipses }),
    conditions: sky.conditions,
    ...(scenario.aurora && { aurora: scenario.aurora }),
    ...(scenario.clouds && { clouds: scenario.clouds }),
    landscapeId: sky.landscapeId,
    entries,
    flights,
    enhanced,
    spectral,
    optics,
    paths,
    rate: opening.rate,
    playing: opening.autoplay,
    view: opening.view,
    allSky: false,
    selected: null,
    featured: null,
    recent: null,
    experiment: null,
  }
  const tick = astronomyTick(epochUtcMs, utcMs, sky.lunarEclipses)
  const calendar = observeAt(observation, tick, shower)
  const sampleEntries =
    entries || flights
      ? createEntryView(site, epochUtcMs, seed, model === 'empirical', shower, authored)
      : null
  const snapshot = sampleEntries ? streamSky(calendar, shower) : calendar
  // Drag previews need the visible shutter only. Rank a whole minute of
  // local entries once on Keep, never for each intermediate pointer sample.
  const window =
    purpose === 'scrub'
      ? null
      : (sampleEntries?.(
          Math.floor(utcMs),
          snapshot.solarLongitudeJ2000Deg,
          minimumMg,
          firstInstant,
        ) ?? null)
  const flightView = flights ? createFlightView(site, seed, shower) : null
  const lightingAt = createObservationLighting()
  const combined = weatherLight()
  // Site, terrain, events and conditions are fixed for this opening. A paused
  // preview can reuse the same world-space light when only the camera moves.
  // The integrator lends its grid until the next sample, so keep just one.
  let lightingUtcMs: number | undefined
  let lighting: ReturnType<typeof lightingAt> | ReturnType<typeof combined> = null
  const blocked = obstructionFor(terrain)
  const spectra = spectral
    ? new Map(
        shower.populations.map(({ id }) => [
          id,
          compileEmission(emissionProfiles[resolveDefaults(shower, id).emission]),
        ]),
      )
    : null
  const emission = scenario.aurora && auroraScience(scenario.aurora)
  const conditions = observingConditions(sky, emission, weather)
  let lastTick = tick
  let skyAt = snapshot
  let env = environment(snapshot, conditions, utcMs)
  return {
    controls,
    weather,
    sampleEntries,
    flightView,
    snapshot,
    window,
    tick,
    paint(
      renderer: Renderer,
      twinkling: boolean,
      grassMotion: boolean,
      flashes: boolean,
      aurora: AuroraDisplay | null = null,
      preview?: {
        instant: number
        view: Readonly<View>
        rect: PreviewRect
        playing: boolean
        rate: number
        motions: readonly MotionSolution[]
        thumbnail?: boolean
      },
      displayDisks?: (frame: Omit<DiskFrame, 'height'>, height?: number) => DiskPresentation,
    ) {
      // Activation and rehearsal share the exact sky, shutter and lighting.
      // Only the preview advances these private queries past the initial draw.
      const at = preview?.instant ?? utcMs
      const rate = preview?.rate ?? opening.rate
      const playing = preview?.playing ?? opening.autoplay
      const second = astronomyTick(epochUtcMs, at, sky.lunarEclipses)
      if (lastTick !== second) {
        const next = observeAt(observation, second, shower)
        skyAt = sampleEntries ? streamSky(next, shower) : next
        env = environment(skyAt, conditions, at)
        lastTick = second
      }
      const suspended = playing && rate > 1
      const light =
        flightView &&
        (model === 'empirical'
          ? flightView.sample(at, minimumMg, enhanced)
          : {
              flights: preview?.motions ?? coverage?.motions ?? [],
              observer: flightView.observer,
              utcMs: at,
              enhanced,
            })
      const frame = light
        ? {
            ...light,
            displayGain: meteorControls(shower, enhanced).brightness,
            flights: composeFlights(authored, light.flights, at, suspended),
            eventEmission: (id: string) => authored.find(id)?.emission,
            eventOptics: (id: string) => authored.find(id)?.definition.appearance,
            blocked,
            appearance: { ...defaultAppearance, optics },
            emissionFor: (id: string) => spectra?.get(id),
          }
        : undefined
      if (!flashes || !frame || suspended || (!scenario.clouds && !authored.events.length)) {
        lightingUtcMs = undefined
        lighting = null
      } else if (lightingUtcMs !== at) {
        lighting = scenario.clouds
          ? combined(frame, env)
          : lightingAt(authored.events, at, frame.observer, env, blocked)
        lightingUtcMs = at
      }
      renderer.setWeather(weather)
      const view = preview?.view ?? opening.view
      renderer.setView(view, skyAt, env, preview?.rect ?? null, terrain)
      // A borrowed canvas must not inherit the active observation's
      // enlargement or selection guard. Detached photos stay astronomical.
      renderer.setDiskPresentation(
        displayDisks?.(
          { env, terrain, planets: presentation.planets, fov: view.fov },
          preview?.rect.height,
        ) ?? noDisks,
      )
      renderer.setSceneTime(at, rate, { ...presentation, twinkling }, grassMotion, aurora, playing)
      renderer.setGuides(null)
      renderer.render(
        [],
        frame,
        null,
        lighting?.field ?? null,
        lighting?.landscape ?? null,
        null,
        lighting && 'cloud' in lighting ? lighting.cloud : null,
        ...(preview?.thumbnail ? ([true] as const) : []),
      )
      return env
    },
  }
}

export type OpeningLayers = ReturnType<typeof openingLayers> & {
  config: Configuration
  coverage: PreparedCoverage | undefined
}

interface Preparation {
  readonly landscapeId: LandscapeId
  readonly terrain: Terrain
  readonly loadTerrain: LoadTerrain
  readonly quality: LandscapeQuality
  readonly limit: number
  readonly signal: AbortSignal
  readonly progress?: (completed: number, total: number) => void
  readonly previous?: AuthoredSky
  /** A restored inspection can use a different panorama and UTC from its parked map. */
  readonly inspectionLandscape?: LandscapeId
  readonly coverageTime?: (config: Configuration, authored: AuthoredSky) => Promise<number | null>
  readonly present: (
    layers: OpeningLayers,
    assets: InstalledLandscape | undefined,
  ) => void | Promise<void>
}

/** A candidate image belongs to this request until the renderer commits it.
 * Retain the same mask and numerical page for a compact GPU allocation retry. */
export async function prepareOpening(input: Destination, request: Preparation) {
  const destination = atOpening(input)
  const {
    scenario: { sky, opening, presentation },
    resolved,
  } = destination
  const { signal, limit, quality } = request
  const { model, profile, structure, site, seed, minimumMg } = sky
  const id = request.inspectionLandscape ?? sky.landscapeId
  async function load(
    tier: LandscapeQuality,
    mask: LoadTerrain | Terrain,
    fallback = false,
  ): Promise<InstalledLandscape> {
    const source = panoramaSource(id, limit, tier)
    const asset = await loadLandscape(id, signal, source.image, mask)
    return { ...asset, tier: source.tier, fallback: fallback || source.fallback }
  }
  let staged: InstalledLandscape | undefined
  try {
    const weather = resolveClouds(destination.scenario.clouds, sky.epochUtcMs, site.elevationM)
    if (destination.scenario.clouds) {
      await prepareWeather(weather)
      signal.throwIfAborted()
    }
    if (request.landscapeId !== id) staged = await load(quality, request.loadTerrain)
    signal.throwIfAborted()
    const terrain = staged ? staged.mask : request.terrain
    if (!terrain) throw new GraphicsError('horizon')
    const definitions = destination.scenario.meteors
    if (definitions) request.progress?.(0, definitions.length)
    const authored = await prepareAuthored(
      definitions,
      sky.epochUtcMs,
      signal,
      request.previous,
      request.progress,
    )
    const config = {
      shower: resolved.shower,
      site,
      terrain,
      model,
      profile,
      structure,
      seed,
      excluded: authored.excluded,
    }
    const at = request.coverageTime
      ? await request.coverageTime(config, authored)
      : presentation.flights && !(opening.autoplay && opening.rate > 1)
        ? resolved.openingUtcMs
        : null
    const coverage =
      at !== null && model !== 'empirical'
        ? await prepareScenarioCoverage(config, at, minimumMg, signal)
        : undefined
    signal.throwIfAborted()
    if (coverage && (at === null || !coverage.matches(config, at, minimumMg)))
      throw Error('Opening coverage does not match the scenario.')
    const layers = {
      ...openingLayers(destination, terrain, authored, weather, coverage),
      coverage,
      config,
    }
    try {
      await request.present(layers, staged)
    } catch (error) {
      if (!(error instanceof LandscapeAllocationError) || staged?.tier !== 'high') throw error
      releaseLandscape(staged)
      staged = undefined
      staged = await load('compact', terrain, true)
      signal.throwIfAborted()
      await request.present(layers, staged)
    }
    staged = undefined
  } finally {
    if (staged) releaseLandscape(staged)
  }
}
