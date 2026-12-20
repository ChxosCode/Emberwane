import { afterEach, expect, it, vi } from 'vitest'
import { effectScope, watch } from 'vue'
import { createStarPreferences } from './useStars'

function session(reduce: boolean) {
  const query = Object.assign(new EventTarget(), { matches: reduce })
  const matchMedia = vi.fn(() => query)
  vi.stubGlobal('matchMedia', matchMedia)
  const scope = effectScope()
  const stars = scope.run(createStarPreferences)!
  expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
  function change(reduced: boolean) {
    query.matches = reduced
    query.dispatchEvent(new Event('change'))
  }
  return { stars, scope, change }
}

afterEach(() => vi.unstubAllGlobals())

it('keeps sky appearance local to a session and observable when the camera is paused', () => {
  const { stars, scope } = session(false)
  expect(stars).toEqual({ appearance: 'natural', milkyWay: true, planets: true, twinkling: true })
  const invalidate = vi.fn()
  scope.run(() => watch(stars, invalidate, { flush: 'sync' }))
  stars.appearance = 'detailed'
  stars.milkyWay = false
  expect(stars.planets).toBe(true)
  stars.planets = false
  stars.twinkling = false
  expect(invalidate).toHaveBeenCalledTimes(4)
  const other = session(false)
  expect(other.stars).toEqual({
    appearance: 'natural',
    milkyWay: true,
    planets: true,
    twinkling: true,
  })
  other.scope.stop()
  scope.stop()
})

it('honors reduced motion by default and keeps an explicit override through system changes', () => {
  const { stars, scope, change } = session(true)
  expect(stars.twinkling).toBe(false)
  expect(stars.milkyWay).toBe(true)
  stars.milkyWay = false
  change(false)
  expect(stars.twinkling).toBe(true)
  change(true)
  expect(stars.twinkling).toBe(false)
  stars.twinkling = true
  change(false)
  change(true)
  expect(stars.twinkling).toBe(true)
  expect(stars.milkyWay).toBe(false)
  scope.stop()
})

it('distinguishes an explicit still sky from one temporarily still under reduced motion', () => {
  const automatic = session(true)
  const still = session(true)
  still.stars.twinkling = true
  still.stars.twinkling = false
  expect(still.stars.twinkling).toBe(false)
  expect(automatic.stars.twinkling).toBe(false)

  automatic.change(false)
  still.change(false)
  expect(automatic.stars.twinkling).toBe(true)
  expect(still.stars.twinkling).toBe(false)
  automatic.scope.stop()
  still.scope.stop()
})

it('reads motion intent without redrawing when only the request changes', () => {
  const { stars, scope, change } = session(false)
  const redraw = vi.fn()
  scope.run(() => watch(stars, redraw, { flush: 'sync' }))
  expect(stars.twinklingIntent).toBeNull()
  change(true)
  expect(stars.twinklingIntent).toBeNull()
  expect(redraw).toHaveBeenCalledOnce()

  stars.twinkling = false
  expect(stars.twinklingIntent).toBe(false)
  change(false)
  expect(stars.twinkling).toBe(false)
  expect(redraw).toHaveBeenCalledOnce()
  stars.twinkling = true
  expect(stars.twinklingIntent).toBe(true)
  expect(redraw).toHaveBeenCalledTimes(2)
  scope.stop()
})

it('removes the motion preference listener on disposal', () => {
  const { stars, scope, change } = session(false)
  scope.stop()
  change(true)
  expect(stars.twinkling).toBe(true)
})
