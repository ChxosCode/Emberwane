import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCameraMotion } from './cameraMotion'

const home = { azimuth: 349, altitude: 45, fov: 72 }
const jupiter = { azimuth: 124, altitude: 49, fov: 30 }
const star = { azimuth: 12, altitude: 78, fov: 45 }
let frame: FrameRequestCallback
beforeEach(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0)
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      frame = callback
      return 1
    }),
  )
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
describe('camera transitions', () => {
  it('redirects from the visible frame without storing it as the previous observation', () => {
    const view = { ...home }
    const motion = createCameraMotion(view, () => false)
    const first = vi.fn(),
      second = vi.fn()
    motion.point(jupiter, first)
    frame(128)
    const interrupted = { ...view }
    expect(interrupted).not.toEqual(home)
    const stale = frame
    expect(motion.point(star, second)).toEqual(home)
    expect(view).toEqual(interrupted)
    stale(700)
    expect(view).toEqual(interrupted)
    frame(700)
    expect(view).toEqual(star)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
    expect(motion.point(home)).toEqual(star)
  })
  it('cancels without arrival on manual input and finishes exactly once at a handoff', () => {
    const view = { ...jupiter }
    const motion = createCameraMotion(view, () => false)
    const done = vi.fn()
    motion.point(home, done)
    frame(128)
    motion.cancel()
    view.azimuth = 80
    frame(850)
    expect(done).not.toHaveBeenCalled()
    expect(view.azimuth).toBe(80)
    motion.point(home, done)
    motion.finish()
    frame(800)
    expect(view).toEqual(home)
    expect(done).toHaveBeenCalledTimes(1)
  })
  it('keeps the 240 ms Flight turn short across north and snaps to the exact target', () => {
    const target = { ...star, altitude: 69 }
    const view = { ...target }
    const motion = createCameraMotion(view, () => false)
    motion.enterFlight(home)
    expect(view).toEqual(home)
    frame(120)
    expect(view).toEqual({ azimuth: 0.5, altitude: 57, fov: 58.5 })
    frame(240)
    expect(view).toEqual(target)
  })
  it('suspends a turn at its visible frame and resumes only the same turn', () => {
    const view = { ...home }
    const motion = createCameraMotion(view, () => false)
    const arrived = vi.fn()
    motion.point(jupiter, arrived)
    frame(100)
    const held = { ...view }
    vi.mocked(performance.now).mockReturnValue(100)
    const resume = motion.pause()!
    frame(5000)
    expect(view).toEqual(held)
    vi.mocked(performance.now).mockReturnValue(5000)
    resume()
    frame(5000)
    expect(view).toEqual(held)
    frame(5800)
    expect(arrived).toHaveBeenCalledOnce()
    motion.point(home, arrived)
    const superseded = motion.pause()!
    motion.cancel()
    superseded()
    frame(6000)
    expect(arrived).toHaveBeenCalledOnce()
    expect(view).toEqual(jupiter)
  })
  it('finishes synchronously without frames under reduced motion', () => {
    const view = { ...home }
    const motion = createCameraMotion(view, () => true)
    const done = vi.fn()
    expect(motion.point(star, done)).toEqual(home)
    expect(view).toEqual(star)
    expect(done).toHaveBeenCalledOnce()
    expect(requestAnimationFrame).not.toHaveBeenCalled()
  })
})
