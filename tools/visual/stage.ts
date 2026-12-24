// This entry is built only by the baseline command. The normal app and
// the capture stage share the observer, workers, assets and draw lifecycle.
import { createApp, h, nextTick, ref, type Ref } from 'vue'
import { useObserver } from '../../src/observer/useObserver'
import { useLunarSurface } from '../../src/observer/useLunarSurface'
import { useStars } from '../../src/observer/useStars'
import { exampleObservation, splitExampleBreakup } from '../../src/observer/examples'
import { landscapes, type LandscapeId } from '../../src/landscapes/registry'
import { createFlightQuery } from '../../src/simulation/flights/region'
import type { Flight } from '../../src/simulation/flights/model'
import { flightObserver } from '../../src/simulation/flights/observer'
import { terrainBlocks } from '../../src/observer/terrain'
import { measureImage } from './metrics'
import { appearanceVersion, trainOptics } from '../../src/simulation/appearance'
import { recordClip } from './video'
import { diagnose } from './diagnostics'
import { grassDifference } from './grassDifference'
import { setProbe } from './probes'
import { treatment, type Variant, type Shot } from './variants'
import { nightUtc, type Scene } from './scenes'

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

function stage(sky: ReturnType<typeof useObserver>, canvas: Ref<HTMLCanvasElement | null>) {
  const { status: moon } = useLunarSurface()
  const stars = useStars()
  const { inspection, scenery } = sky
  function healthy() {
    const state = sky.graphics.value.stage
    if (document.hidden || state === 'lost' || state === 'failure')
      throw Error('Sky unavailable: ' + state)
    if (
      sky.galaxyFallback.value ||
      scenery.failure ||
      scenery.fallback ||
      moon.value === 'fallback'
    )
      throw Error('Incomplete sky or landscape assets')
    if (
      sky.preparation.value === 'failed' ||
      sky.exampleStatus.value === 'failed' ||
      inspection.trialStatus === 'failed'
    )
      throw Error(sky.exampleError.value || 'Failed to calculate the requested sky')
  }
  // Let Vue apply changes and the observer draw before checking for new
  // pending worker requests. Never treat a loading frame as a baseline.
  async function settle(condition = () => true) {
    const start = performance.now()
    await nextTick()
    do {
      await nextFrame()
      healthy()
      if (performance.now() - start > 45000) throw Error('Timed out preparing sky')
    } while (
      !sky.ready.value ||
      !condition() ||
      scenery.pending ||
      moon.value === 'loading' ||
      sky.galaxyStatus.value === 'loading' ||
      sky.preparation.value !== 'ready' ||
      inspection.pending.length
    )
    await nextFrame()
    healthy()
  }

  let target = 0
  let empirical: Flight | undefined
  let solution: typeof inspection.active
  let enhanced = false
  let trainEnabled = false
  let liveLens: typeof inspection.appearance
  async function prepare(scene: Scene) {
    await settle()
    sky.playing.value = false
    const epoch = Date.parse(scene.epoch)
    const { site } = exampleObservation(scene.id === 'V14' ? 'galaxy' : 'watch')
    let flight
    if (scene.inspection) {
      sky.launchExample(scene.inspection)
      await settle(() => sky.exampleStatus.value === 'ready')
      if (scene.inspection === 'inspect') {
        inspection.editBreakup(splitExampleBreakup)
        await settle(() => inspection.trialStatus === 'ready')
        inspection.activate('experiment')
      }
      if (
        scene.inspection === 'fireball' &&
        (inspection.appearance.surface.mode !== 'both' ||
          inspection.appearance.illumination.mode !== 'physical')
      )
        throw Error('Unexpected illumination in the guided trial')
      inspection.follow = false
      inspection.loop = false
      flight = inspection.active
      solution = flight
      if (
        !flight ||
        flight.entry.id !== scene.entry ||
        (scene.inspection === 'train' ? !inspection.trainMode : flight.model !== 'experiment')
      )
        throw Error('Wrong inspection solution')
      target = scene.anchor === 'end' ? flight.endMs + 60000 : flight.peakMs
    } else {
      // Begin on a whole second as in the app, leaving room for the clip lead-in.
      const first = scene.id === 'V13' ? Date.parse(nightUtc) : epoch
      // Gold compares this archived set of shots against the original optics.
      // A Phase B comparison uses review:clouds --air and the same live renderer.
      const { atmosphere: _revision, ...legacy } = sky.observationSetup()
      sky.openMap({
        ...legacy,
        observation: { site, epochUtcMs: Math.floor(first / 1000) * 1000 - 5000 },
        model: 'empirical',
        entries: false,
        flights: !!scene.entry,
      })
      if (scene.id === 'V06' || scene.id === 'V07')
        sky.conditions.value = {
          ...sky.conditions.value,
          azimuthDeg: scene.id === 'V06' ? 265 : 180,
        }
      if (scene.entry) {
        flight = createFlightQuery(site, sky.seed.value)(epoch - 1, epoch + 1).find(
          (f) => f.entry.id === scene.entry,
        )
        if (!flight || flight.entry.massMg < sky.minimumMg.value)
          throw Error('Missing flight ' + scene.entry)
        empirical = flight
      }
      target = epoch
    }
    sky.rate.value = 1
    sky.cancelFocus()
    const lens = inspection.inspecting ? inspection.appearance : inspection.skyAppearance
    liveLens = lens
    enhanced = inspection.enhanced
    trainEnabled = inspection.trainEnabled
    return {
      site,
      seed: sky.seed.value,
      minimumMg: sky.minimumMg.value,
      stars: { ...stars },
      conditions: sky.conditions.value,
      model: inspection.inspecting
        ? inspection.current
        : inspection.flightsEnabled
          ? inspection.skyModel
          : null,
      event: flight && {
        id: flight.entry.id,
        entryMs: flight.entry.utcMs,
        massMg: flight.entry.massMg,
        onsetMs: flight.onsetMs,
        peakMs: flight.peakMs,
        endMs: flight.endMs,
      },
      targetMs: target,
      profile: inspection.profile,
      trial: inspection.trial,
      breakup: inspection.breakup,
      train: inspection.trainMode ? inspection.trainSettings : null,
      enhanced: inspection.enhanced,
      spectral: inspection.inspecting ? inspection.spectral : inspection.skySpectral,
      appearanceVersion,
      lens,
      trainOptics: trainOptics(lens),
    }
  }
  // A baseline run uses the live renderer untouched. The study always installs
  // its own frozen control, including when returning from a diagnostic.
  function apply(id: Variant) {
    const recipe = treatment(liveLens, id)
    setProbe(recipe.probe, recipe.lens)
    if (inspection.inspecting) {
      // The illumination and terrain passes also need the correct shutter.
      inspection.editAppearance(recipe.lens)
      inspection.spectral = recipe.spectral
    } else inspection.skySpectral = recipe.spectral
    return recipe
  }
  async function show(shot: Shot, skyOnly = false) {
    if (skyOnly) inspection.flightsEnabled = false
    // For the erosion close-up sample only the direct light from the same
    // Thermal flight. Restore the guide's enhanced train for the age series.
    const gain = enhanced && !shot.closeUp
    const train = trainEnabled && !shot.closeUp
    if (!skyOnly && inspection.trainMode) {
      inspection.enhanced = gain
      inspection.trainEnabled = train
    }
    const terrain: LandscapeId = shot.prairie ? 'open-prairie' : 'mountain-valley'
    if (scenery.id !== terrain) {
      scenery.switchTo(terrain)
      await settle(() => scenery.id === terrain)
    }
    sky.conditions.value = { ...sky.conditions.value, moonlight: shot.moonlight }
    Object.assign(sky.view, shot.view)
    const utcMs = target + shot.offsetMs
    sky.seekFlight(utcMs)
    await settle()
    const skyUtcMs = sky.snapshot.value?.utcMs
    if (solution && !skyOnly && inspection.active !== solution)
      throw Error('Physical solution changed during ' + shot.key)
    if (!skyOnly && (inspection.enhanced !== gain || inspection.trainEnabled !== train))
      throw Error('Wrong gain or train state in ' + shot.key)
    if (
      sky.playing.value ||
      skyUtcMs !== Math.floor(utcMs / 1000) * 1000 ||
      (inspection.inspecting && inspection.utcMs !== utcMs) ||
      sky.view.azimuth !== shot.view.azimuth ||
      sky.view.altitude !== shot.view.altitude ||
      sky.view.fov !== shot.view.fov
    )
      throw Error('Time or camera does not match ' + shot.key)
    const { appearanceRevision, obstructionRevision } = landscapes[terrain]
    // The instantaneous ray and the integrated visible history are different
    // quantities when a meteor passes behind a branch.
    let direction = null
    if (empirical && utcMs >= empirical.onsetMs && utcMs <= empirical.endMs) {
      const ray = flightObserver(sky.snapshot.value!.site).measure(empirical, utcMs)
      direction = {
        azimuthDeg: ray.azimuthDeg,
        altitudeDeg: ray.altitudeDeg,
        angularDegS: ray.angularDegS,
        blocked: ray.occluded || terrainBlocks(sky.terrain.value!, ray),
      }
    }
    return {
      utcMs,
      opticalW: solution ? (solution.sample(utcMs)?.opticalW ?? 0) : null,
      enhanced: gain,
      trainEnabled: train,
      skyUtcMs,
      terrain,
      appearanceRevision,
      obstructionRevision,
      quality: scenery.activeQuality,
      direction,
      moonlight: shot.moonlight,
      view: shot.view,
      width: canvas.value!.width,
      height: canvas.value!.height,
    }
  }
  async function movie(settings: NonNullable<Scene['movie']>, speed = 1) {
    const from = target - settings.beforeMs
    const to = target + settings.afterMs
    sky.rate.value = speed
    sky.seekFlight(from)
    await settle()
    if (inspection.inspecting && (from < inspection.start || to > inspection.stop))
      throw Error('Movie outside inspection window')
    const result = await recordClip(
      canvas.value!,
      (to - from) / speed,
      () => {
        sky.playing.value = true
      },
      () => {
        healthy()
        if (sky.preparation.value !== 'ready') throw Error('Worker hold during movie')
      },
    )
    sky.playing.value = false
    sky.rate.value = 1
    return { from, to, speed, ...result }
  }
  async function pan() {
    const from = sky.view.azimuth
    if (sky.playing.value) throw Error('Pan requires paused simulation time')
    let start = 0
    const clip = await recordClip(
      canvas.value!,
      9000,
      () => {
        start = performance.now()
      },
      () => {
        healthy()
        sky.view.azimuth = (from + Math.min(360, (performance.now() - start) * 0.04)) % 360
      },
    )
    sky.view.azimuth = from
    await settle()
    return clip
  }
  async function grass(shot: Shot, enabled: boolean, skyOnly = false) {
    scenery.setGrassMotion(enabled)
    const meta = await show(shot, skyOnly)
    if (scenery.grassMotion !== (enabled && shot.prairie))
      throw Error('Unexpected grass motion state')
    return meta
  }
  return { prepare, show, movie, measure, apply, pan, compare, grass, compareGrass }
}

// Decode the actual compositor screenshots, including WebGL quantization.
// A second pass switches the flight layer off at exactly the same UTC.
async function decode(encoded: string, central = false) {
  const png = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))
  const bitmap = await createImageBitmap(new Blob([png], { type: 'image/png' }))
  const { width, height } = bitmap
  const ctx = new OffscreenCanvas(width, height).getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const half = Math.floor(Math.min(width / 2, height / 5))
  const region = central
    ? {
        x: Math.floor(width / 2) - half,
        y: Math.floor(height / 2) - half,
        width: half * 2,
        height: half * 2,
      }
    : { x: 0, y: 0, width, height }
  const pixels = ctx.getImageData(region.x, region.y, region.width, region.height).data
  return { width, height, region, pixels }
}
async function compareGrass({ a, b, view }: { a: string; b: string; view: Scene['view'] }) {
  const still = await decode(a)
  const motion = await decode(b)
  if (still.width !== motion.width || still.height !== motion.height)
    throw Error('Grass image dimensions differ')
  return grassDifference(still.width, still.height, view, still.pixels, motion.pixels)
}
async function compare({
  image,
  sky,
  id,
  terrain,
}: {
  image: string
  sky: string
  id: string
  terrain: LandscapeId
}) {
  const frame = await decode(image)
  const control = await decode(sky)
  if (frame.width !== control.width || frame.height !== control.height)
    throw Error('Mismatched background')
  const result = diagnose(frame.width, frame.height, frame.pixels, control.pixels, id, terrain)
  if (!result.meanLuma) throw Error('Blank capture')
  return result
}
async function measure({ image, sky, central }: { image: string; sky?: string; central: boolean }) {
  const frame = await decode(image, central)
  const control = sky ? await decode(sky, central) : null
  if (control && (control.width !== frame.width || control.height !== frame.height))
    throw Error('Background dimensions changed')
  const { region } = frame
  const metrics = measureImage(region.width, region.height, frame.pixels, control?.pixels)
  if (!metrics.meanLuma) throw Error('Blank capture')
  return { region, ...metrics }
}

export type CaptureStage = ReturnType<typeof stage>
createApp({
  setup() {
    const canvas = ref<HTMLCanvasElement | null>(null)
    const sky = useObserver(canvas)
    // Read the same injected star and lunar preferences as the controls.
    const Controls = {
      setup() {
        Object.assign(window, { baseline: stage(sky, canvas) })
        return () => null
      },
    }
    return () => [h('canvas', { ref: canvas }), h(Controls)]
  },
}).mount('main')
