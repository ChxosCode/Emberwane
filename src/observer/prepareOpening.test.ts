import { afterEach, expect, it, vi } from 'vitest'
import * as assets from '../renderer/skyAssets'
import { createScenario, openingAt } from '../scenarios'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import type { ShowerModel } from '../simulation/showers'
import { motionSolution, solveMotion } from '../simulation/solutions'
import { defaultConditions } from '../simulation/visibility/environment'
import { examples } from './examples'
import { prepareOpening, type OpeningLayers } from './scenarioActivation'
import * as coverage from './scenarioCoverage'
import { clearHorizon } from './terrain'

const guide = examples.watch
const at = guide.target.utcMs + 500.125
function destination(model: ShowerModel, autoplay = false, flights = true, rate = 60) {
  const result = createScenario({
    sky: {
      ...guide.observation,
      landscapeId: guide.landscapeId,
      shower: { id: guide.shower.id, version: guide.shower.version },
      seed: guide.seed,
      model,
      profile: 'reference',
      structure: 'intact',
      minimumMg: guide.shower.defaults.minimumMg,
      conditions: defaultConditions,
    },
    presentation: {
      entries: false,
      flights,
      paths: false,
      enhanced: false,
      spectral: false,
      optics: 'refined',
      appearance: 'natural',
      milkyWay: true,
      planets: true,
      twinkling: null,
      grassMotion: null,
    },
    opening: { ...openingAt(at, guide.view, rate), autoplay },
  })
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result
}

function setup(switchLandscape = false) {
  const control = new AbortController()
  const present = vi.fn<Parameters<typeof prepareOpening>[1]['present']>()
  const request = {
    landscapeId: switchLandscape ? ('mountain-valley' as const) : guide.landscapeId,
    terrain: clearHorizon,
    loadTerrain: vi.fn(async () => clearHorizon),
    quality: 'high' as const,
    limit: 8192,
    signal: control.signal,
    present,
  }
  const closes: ReturnType<typeof vi.fn>[] = []
  const load = vi
    .spyOn(assets, 'loadLandscape')
    .mockImplementation(async (id, signal, _, terrain) => {
      const close = vi.fn()
      closes.push(close)
      const mask = typeof terrain === 'function' ? await terrain(id, signal) : (terrain ?? null)
      return { id, mask, image: { close } as unknown as ImageBitmap }
    })
  const prepare = vi
    .spyOn(coverage, 'prepareScenarioCoverage')
    .mockResolvedValue({ motions: [], matches: () => true })
  return { request, present, load, prepare, closes, control }
}
afterEach(() => vi.restoreAllMocks())

it.each([
  ['thermal', false, true, 60, 1],
  ['classical', true, true, 1, 1],
  ['thermal', true, true, 60, 0],
  ['classical', false, false, 1, 0],
  ['empirical', false, true, 1, 0],
] as const)(
  'prepares %s autoplay=%s flights=%s at %s×',
  async (model, autoplay, flights, rate, calls) => {
    const { request, present, load, prepare } = setup()
    await prepareOpening(destination(model, autoplay, flights, rate), request)
    expect(load).not.toHaveBeenCalled()
    expect(prepare).toHaveBeenCalledTimes(calls)
    expect(present).toHaveBeenCalledOnce()
    const [layers, landscape] = present.mock.calls[0]!
    expect(landscape).toBeUndefined()
    expect(layers.controls).toMatchObject({ model, playing: autoplay, flights, rate, utcMs: at })
    if (calls) expect(layers.coverage?.motions).toEqual([])
    else expect(layers.coverage).toBeUndefined()
  },
)

it('keeps the mask and calculated frame through a single Compact retry', async () => {
  const { request, present, prepare, load, closes } = setup(true)
  const entry = createArrivals(guide.seed).between(
    guide.target.utcMs,
    guide.target.utcMs + 1,
    entryRegion(guide.observation.site, 150),
  )[0]!
  const motions = [motionSolution(solveMotion(entry, 'thermal'))]
  prepare.mockResolvedValue({ motions, matches: () => true })
  present.mockImplementationOnce(() => {
    throw new assets.LandscapeAllocationError()
  })
  await prepareOpening(destination('thermal'), request)
  expect(load).toHaveBeenCalledTimes(2)
  expect(request.loadTerrain).toHaveBeenCalledOnce()
  expect(load.mock.calls[1]![3]).toBe(clearHorizon)
  expect(prepare).toHaveBeenCalledOnce()
  expect(present).toHaveBeenCalledTimes(2)
  const [layers, next] = present.mock.calls[1]!
  expect(layers).toBe(present.mock.calls[0]![0])
  expect(next).toMatchObject({ tier: 'compact', fallback: true })
  expect(closes[0]).toHaveBeenCalledOnce()
  expect(closes[1]).not.toHaveBeenCalled()
  const render = vi.fn()
  layers.paint(
    {
      setView: vi.fn(),
      setDiskPresentation: vi.fn(),
      setWeather: vi.fn(),
      setSceneTime: vi.fn(),
      setGuides: vi.fn(),
      render,
    } as unknown as Parameters<OpeningLayers['paint']>[0],
    false,
    false,
    true,
  )
  expect(render.mock.calls[0]![1].flights).toBe(motions)
})

it('discards a superseded image even when the loader resolves after abort', async () => {
  const { request, present, prepare, closes, control } = setup(true)
  const pending = prepareOpening(destination('thermal'), request)
  control.abort()
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect(prepare).not.toHaveBeenCalled()
  expect(present).not.toHaveBeenCalled()
  expect(closes[0]).toHaveBeenCalledOnce()
})

it('rejects mismatched coverage and closes the candidate before presentation', async () => {
  const { request, prepare, present, closes } = setup(true)
  prepare.mockResolvedValue({ motions: [], matches: () => false })
  await expect(prepareOpening(destination('thermal'), request)).rejects.toThrow(/coverage/i)
  expect(present).not.toHaveBeenCalled()
  expect(closes[0]).toHaveBeenCalledOnce()
})
