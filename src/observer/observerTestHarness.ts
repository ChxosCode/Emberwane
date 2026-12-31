import { afterEach, beforeEach, vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { solveTrace } from '../simulation/solutions'
import type { createSkyBuffer } from './skyBuffer'
import type { Calculation, CalculationResult } from './useSolutions'
import type { ObservationStart } from './examples'
import * as examples from './examples'
import { useObserver } from './useObserver'

// Exercise the real clock, arrival stream, solvers and Vue observers. The test
// drives each worker reply and presented frame explicitly.
const mount = vi.hoisted(() => vi.fn<(setup: () => Promise<void>) => void>())
const unmount = vi.hoisted(() => vi.fn<(cleanup: () => void) => void>())
const setView = vi.hoisted(() => vi.fn())
const render = vi.hoisted(() => vi.fn())
const verifyOpeningFrame = vi.hoisted(() => vi.fn())
const stageLandscape = vi.hoisted(() => vi.fn(() => ({ commit: vi.fn(), rollback: vi.fn() })))
const readSky = vi.hoisted(() => vi.fn<ReturnType<typeof createSkyBuffer>['read']>(() => []))
vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  onMounted: mount,
  onBeforeUnmount: unmount,
  provide: vi.fn(),
}))
vi.mock('../renderer/renderer', () => ({
  createRenderer: async () => ({
    assets: {
      landscape: {
        image: {},
        tier: 'high',
        fallback: false,
        mask: { width: 1, height: 1, alpha: Uint8Array.of(0) },
      },
    },
    setView,
    setDiskPresentation() {},
    setWeather() {},
    stageLandscape,
    verifyOpeningFrame,
    setGuides: () => null,
    setSceneTime() {},
    setLandscape() {},
    maxTextureSize: 8192,
    render,
    project: () => null,
    catalog: [],
    dispose() {},
  }),
}))
vi.mock('./terrain', () => ({
  obstructionFor: () => () => false,
  terrainBlocks: () => false,
}))
vi.mock('./skyBuffer', () => ({
  createSkyBuffer: () => ({ reset() {}, cancel() {}, read: readSky, failed: () => false }),
}))

const jobs: { job: Calculation; reply: (fail?: boolean) => void }[] = []
class Worker {
  onmessage?: (e: { data: CalculationResult }) => void
  terminate() {}
  postMessage(job: Calculation) {
    jobs.push({
      job,
      reply: (fail) => {
        const { serial, entry, model, breakup, experiment, profile } = job
        const data = fail
          ? { serial, error: 'Failed test job' }
          : {
              serial,
              profile,
              showerKey: job.showerKey,
              trace: solveTrace(entry, model, experiment, {
                profile,
                camo: job.camo,
                surfaceMassFraction: job.shell ? 0.25 : 1,
                ...(breakup && { breakup }),
              }),
            }
        this.onmessage?.({ data })
      },
    })
  }
}
let draw: () => void
let scope = effectScope()
beforeEach(() => {
  scope = effectScope()
  vi.useFakeTimers()
  vi.stubGlobal('Worker', Worker)
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: false }),
    setTimeout,
    addEventListener() {},
    removeEventListener() {},
  })
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((request: () => void) => {
      draw = request
      return 1
    }),
  )
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => {
  scope.stop()
  for (const [cleanup] of unmount.mock.calls) cleanup()
  mount.mockClear()
  unmount.mockClear()
  setView.mockClear()
  render.mockReset()
  verifyOpeningFrame.mockReset()
  stageLandscape.mockReset()
  readSky.mockClear()
  jobs.length = 0
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

export function beforeMount(startInDemo = false, initial?: ObservationStart, exploration = false) {
  const surface = Object.assign(new EventTarget() as HTMLCanvasElement, {
    width: 1280,
    clientWidth: 1280,
    clientHeight: 800,
  })
  // Legacy replay and workspace contracts exercise a fixed Chicago stream
  // with the same preloaded Prairie as the guides. Use startExploration for
  // the ordinary seasonal, resource-free horizon.
  const fixed =
    !exploration && !initial && !startInDemo
      ? vi
          .spyOn(examples, 'presetObservation')
          .mockImplementationOnce(() => examples.initialObservation('watch'))
      : undefined
  try {
    const ui = scope.run(() => useObserver(shallowRef(surface), startInDemo, initial))!
    return { ui, surface, initialize: mount.mock.calls[0]![0] }
  } finally {
    fixed?.mockRestore()
  }
}

export function startExploration(utcMs = Date.UTC(2026, 3, 7, 5, 14, 10, 731)) {
  return start(false, undefined, utcMs)
}
export async function start(startInDemo = false, initial?: ObservationStart, utcMs?: number) {
  const { ui, initialize } = beforeMount(startInDemo, initial, utcMs !== undefined)
  vi.advanceTimersByTime(12_000)
  if (utcMs !== undefined) vi.setSystemTime(utcMs)
  await initialize()
  return ui
}
export async function settle(fail?: Calculation['model']) {
  await nextTick()
  vi.runAllTimers()
  while (jobs.length) {
    const { job, reply } = jobs.shift()!
    reply(job.model === fail)
    await nextTick()
    vi.runAllTimers()
  }
  draw()
  await nextTick()
}

export function capture(app: ReturnType<typeof useObserver>) {
  const result = app.captureScenario()
  if (!result.ok) throw Error(result.message)
  return result.scenario
}

export { draw, jobs, readSky, setView, render, verifyOpeningFrame, stageLandscape }
