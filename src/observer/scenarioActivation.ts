import { observeAt } from '../astronomy/observation'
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
import { createFlightView } from './flights'
import { prepareScenarioCoverage, type PreparedCoverage } from './scenarioCoverage'
import type { Configuration } from './skyProtocol'
import { obstructionFor, type Terrain } from './terrain'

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
type Renderer = Awaited<ReturnType<typeof createRenderer>>

/** Compute the opening from the resolved inputs without changing the active
 * observer, its worker or its private visit. Reuse these queries after the draw. */
function openingLayers(
  { scenario, resolved }: Destination,
  terrain: Terrain,
  authored: AuthoredSky,
  coverage?: PreparedCoverage,
) {
  const { sky, presentation, opening } = scenario
  const { shower, openingUtcMs: utcMs } = resolved
  const { site, epochUtcMs, model, seed, minimumMg, profile, structure } = sky
  const { entries, flights, enhanced, spectral, optics, paths } = presentation
  const observation = { epochUtcMs, site }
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
    conditions: sky.conditions,
    ...(scenario.aurora && { aurora: scenario.aurora }),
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
  const tick = Math.floor((utcMs - epochUtcMs) / 1000)
  const calendar = observeAt(observation, tick, shower)
  const sampleEntries =
    entries || flights
      ? createEntryView(site, epochUtcMs, seed, model === 'empirical', shower, authored)
      : null
  const snapshot = sampleEntries ? streamSky(calendar, shower) : calendar
  const window =
    sampleEntries?.(Math.floor(utcMs), snapshot.solarLongitudeJ2000Deg, minimumMg, earliestUtcMs) ??
    null
  const flightView = flights ? createFlightView(site, seed, shower) : null
  const light =
    flightView &&
    (model === 'empirical'
      ? flightView.sample(utcMs, minimumMg, enhanced)
      : { flights: coverage?.motions ?? [], observer: flightView.observer, utcMs, enhanced })
  const spectra = spectral
    ? new Map(
        shower.populations.map(({ id }) => [
          id,
          compileEmission(emissionProfiles[resolveDefaults(shower, id).emission]),
        ]),
      )
    : null
  const suspended = opening.autoplay && opening.rate > 1
  const frame = light
    ? {
        ...light,
        flights: composeFlights(authored, light.flights, utcMs, suspended),
        eventEmission: (id: string) => authored.find(id)?.emission,
        eventOptics: (id: string) => authored.find(id)?.definition.appearance,
        blocked: obstructionFor(terrain),
        appearance: { ...defaultAppearance, optics },
        emissionFor: (id: string) => spectra?.get(id),
      }
    : undefined
  const emission = scenario.aurora && auroraScience(scenario.aurora)
  const env = environment(
    snapshot,
    emission ? { ...sky.conditions, aurora: emission } : sky.conditions,
  )
  return {
    controls,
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
    ) {
      // A staged draw borrows its own grid, leaving the active sky intact
      // until the renderer accepts this opening (including allocation retry).
      const lighting =
        flashes && frame && !suspended && authored.events.length
          ? createObservationLighting()(authored.events, utcMs, frame.observer, env, frame.blocked)
          : null
      renderer.setView(opening.view, snapshot, env, null, terrain)
      renderer.setSceneTime(
        utcMs,
        opening.rate,
        { ...presentation, twinkling },
        grassMotion,
        aurora,
        opening.autoplay,
      )
      renderer.setGuides(null)
      renderer.render([], frame, null, lighting?.field ?? null, lighting?.landscape ?? null)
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
export async function prepareOpening(destination: Destination, request: Preparation) {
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
      undefined,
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
    const layers = { ...openingLayers(destination, terrain, authored, coverage), coverage, config }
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
