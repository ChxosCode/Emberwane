import { expect, it, vi } from 'vitest'
import { LIGHT_HISTORY_MS } from '../simulation/flights/exposure'
import { createFlight } from '../simulation/flights/model'
import type { GalaxyData } from '../renderer/galaxy'
import { createEntryView } from './entries'
import { exampleEntry, examples } from './examples'
import { createGalaxyLayer, protectsCrossing } from './useGalaxy'

const bytes = { light: Uint8Array.of(120), color: Uint8Array.of(20, 30) }

function fixture() {
  const loads: { signal: AbortSignal; resolve: (result: GalaxyData | null) => void }[] = []
  const redraw = vi.fn()
  const survey = createGalaxyLayer(
    redraw,
    (signal) => new Promise((resolve) => loads.push({ signal, resolve })),
  )
  const renderer = {
    galaxyReady: false,
    setGalaxy: vi.fn(() => (renderer.galaxyReady = true)),
    setGalaxyBlend: vi.fn(),
  }
  function draw(now: number, protect = false, reduced = false, enabled = true) {
    const updated = survey.prepare(renderer, now, enabled, protect, reduced)
    return survey.presented(enabled, updated)
  }
  return { survey, renderer, loads, redraw, draw }
}

it('starts on the first astronomical presentation and draws only the required visible frames', async () => {
  const { survey, renderer, draw, loads, redraw } = fixture()
  draw(0, false, false, false)
  expect(loads).toHaveLength(0)
  draw(0)
  draw(10)
  expect(loads).toHaveLength(1)
  loads[0]!.resolve(bytes)
  await Promise.resolve()
  expect(redraw).toHaveBeenCalledOnce()
  expect(renderer.setGalaxy).not.toHaveBeenCalled()
  expect(draw(10000, true)).toBe(false)
  expect(renderer.setGalaxy).not.toHaveBeenCalled()
  expect(draw(12000)).toBe(true)
  expect(renderer.setGalaxyBlend).toHaveBeenLastCalledWith(0)
  expect(draw(12300)).toBe(true)
  expect(renderer.setGalaxyBlend).toHaveBeenLastCalledWith(0.5)
  survey.interrupt(false)
  draw(50000)
  expect(renderer.setGalaxyBlend).toHaveBeenLastCalledWith(0.5)
  draw(50100, true)
  draw(60000)
  expect(renderer.setGalaxyBlend).toHaveBeenLastCalledWith(0.5)
  expect(draw(60300)).toBe(false)
  expect(renderer.setGalaxyBlend).toHaveBeenLastCalledWith(1)
  expect(survey.status.value).toBe('ready')
  renderer.setGalaxyBlend.mockClear()
  expect(draw(70000)).toBe(false)
  expect(renderer.setGalaxyBlend).not.toHaveBeenCalled()
  expect(renderer.setGalaxy).toHaveBeenCalledExactlyOnceWith(bytes)
  survey.interrupt(true)
  renderer.galaxyReady = false
  expect(draw(71000, true)).toBe(false)
  expect(renderer.setGalaxyBlend).toHaveBeenLastCalledWith(1)
  expect(renderer.setGalaxy).toHaveBeenCalledTimes(2)
  expect(loads).toHaveLength(1)
})

it('cancels superseded requests and ignores stale replies, even after teardown', async () => {
  const { survey, draw, loads, redraw } = fixture()
  draw(0)
  draw(1, false, false, false)
  expect(loads[0]!.signal.aborted).toBe(true)
  draw(2)
  expect(loads).toHaveLength(2)
  loads[0]!.resolve(bytes)
  await Promise.resolve()
  expect(redraw).not.toHaveBeenCalled()
  survey.dispose()
  expect(loads[1]!.signal.aborted).toBe(true)
  loads[1]!.resolve(bytes)
  await Promise.resolve()
  expect(redraw).not.toHaveBeenCalled()
})

it('retries transport with a fresh request and allocation with retained bytes, respecting reduced motion', async () => {
  const { survey, renderer, draw, loads } = fixture()
  draw(0)
  loads[0]!.resolve(null)
  await Promise.resolve()
  draw(1)
  expect(survey.status.value).toBe('fallback')
  expect(loads).toHaveLength(1)
  survey.retry()
  draw(2)
  loads[1]!.resolve(bytes)
  await Promise.resolve()
  renderer.setGalaxy.mockReturnValueOnce(false)
  draw(3)
  expect(survey.status.value).toBe('fallback')
  survey.retry()
  draw(4, true, true)
  expect(renderer.setGalaxy).toHaveBeenCalledTimes(1)
  expect(draw(5, false, true)).toBe(false)
  expect(renderer.setGalaxyBlend).toHaveBeenCalledExactlyOnceWith(1)
  expect(survey.status.value).toBe('ready')
  expect(loads).toHaveLength(2)
})

it.each(['watch', 'watchPerseids', 'moonlit'] as const)(
  'keeps survey changes clear of the %s flight and wake',
  (id) => {
    const { shower, observation, seed } = examples[id]
    const { site, epochUtcMs } = observation
    const window = createEntryView(site, epochUtcMs, seed, true, shower)(epochUtcMs, 0, 0)
    const entry = exampleEntry(window.timeline, id)!
    const flight = createFlight(entry, shower)!
    expect(protectsCrossing(flight, epochUtcMs, 1)).toBe(false)
    expect(protectsCrossing(flight, entry.utcMs - 1200, 2)).toBe(true)
    expect(protectsCrossing(flight, entry.utcMs - 600, 1)).toBe(true)
    expect(protectsCrossing(flight, flight.peakMs, 1)).toBe(true)
    expect(protectsCrossing(flight, flight.endMs + LIGHT_HISTORY_MS, 1)).toBe(true)
    expect(protectsCrossing(flight, flight.endMs + LIGHT_HISTORY_MS + 251, 1)).toBe(false)
  },
)
