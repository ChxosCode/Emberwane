import { loadGalaxy } from '../renderer/galaxy'
import { loadLunarSurface } from '../renderer/lunarSurface'
import { createRenderer } from '../renderer/renderer'
import { releaseLandscape } from '../renderer/skyAssets'
import { resolveScenario, type Scenario } from '../scenarios'
import { createTerrainLoader } from './horizon'
import { prepareOpening } from './scenarioActivation'
import { withAurora } from './useAurora'

const size = { width: 448, height: 280 }

/** One detached renderer per batch. Never seek the live camera, sample a
 * private checkpoint, or borrow a panorama owned by the current observer. */
export function createPhotoRenderer() {
  const canvas = document.createElement('canvas')
  const terrain = createTerrainLoader()
  let renderer: Awaited<ReturnType<typeof createRenderer>> | undefined
  let cometReady: (() => void) | undefined

  async function render(scenario: Scenario, signal: AbortSignal) {
    const destination = resolveScenario(scenario)
    if (!destination.ok) throw Error('Invalid saved observation')
    signal.throwIfAborted()
    const target = (renderer ??= await createRenderer(
      canvas,
      signal,
      () => {},
      terrain.load,
      undefined,
      () => cometReady?.(),
      'open-sky',
      size,
    ))
    const { landscape } = target.assets
    if (!landscape.mask) throw Error('Missing horizon')
    const { presentation, sky, opening } = destination.scenario
    if (presentation.milkyWay && !target.galaxyReady) {
      const survey = await loadGalaxy(signal)
      if (survey && target.setGalaxy(survey)) target.setGalaxyBlend(1)
    }
    // The disk spans only a few pixels in an ordinary wide view.
    if (sky.conditions.moonlight && opening.view.fov < 20 && !target.lunarMapped) {
      const moon = await loadLunarSurface(signal).catch(() => null)
      signal.throwIfAborted()
      if (moon) target.setLunarSurface(moon)
    }
    let photo = ''
    await prepareOpening(destination, {
      signal,
      landscapeId: landscape.id,
      terrain: landscape.mask,
      loadTerrain: terrain.load,
      quality: 'compact',
      limit: target.maxTextureSize,
      async present(layers, staged) {
        if (staged) target.setLandscape(staged)
        const aurora = withAurora(scenario.aurora, 'standard')
        function draw() {
          layers.paint(
            target,
            presentation.twinkling ?? false,
            presentation.grassMotion ?? false,
            true,
            aurora,
          )
        }
        draw()
        // The comet layer builds its dust map asynchronously after first draw.
        if (target.cometStatus() === 'preparing') {
          await new Promise<void>((done) => {
            const timer = setTimeout(finish, 3000)
            function finish() {
              clearTimeout(timer)
              signal.removeEventListener('abort', finish)
              cometReady = undefined
              done()
            }
            cometReady = finish
            signal.addEventListener('abort', finish, { once: true })
          })
          signal.throwIfAborted()
          draw()
        }
        target.verifyOpeningFrame()
        // WebGL may discard its buffer at the next paint. Encode now, without
        // enabling preserveDrawingBuffer or including any HTML controls.
        photo = canvas.toDataURL('image/jpeg', 0.9)
      },
    })
    return photo
  }

  function dispose() {
    terrain.discard()
    if (renderer) {
      renderer.dispose()
      releaseLandscape(renderer.assets.landscape)
      renderer = undefined
    }
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    canvas.width = canvas.height = 0
  }
  return { render, dispose }
}
