import { expect, it, vi } from 'vitest'
import { LandscapeAllocationError, type LandscapeAssets } from '../renderer/skyAssets'
import { clearHorizon, type Terrain } from './terrain'
import { initialView } from './view'
import { landscapeView } from './landscape'
import { createLandscapeController } from './useLandscape'
import { Playback } from './playback'

const valley = 'mountain-valley'
const prairie = 'open-prairie'
function setup(maxTextureSize = 8192, reducedMotion = () => false) {
  const loads: {
    signal: AbortSignal
    width: number
    mask: Terrain
    finish: () => void
    fail: () => void
    close: ReturnType<typeof vi.fn>
  }[] = []
  const hold = vi.fn()
  let installed: Terrain | null = clearHorizon
  const apply = vi.fn((assets: LandscapeAssets) => {
    installed = assets.mask
  })
  const mask = vi.fn((_id: string, _signal: AbortSignal) => Promise.resolve(clearHorizon))
  const controller = createLandscapeController(
    {
      view: { ...initialView },
      reducedMotion,
      terrain: () => installed,
      meteor: () => null,
      hold,
      apply,
      aim: vi.fn(),
      maxSize: () => maxTextureSize,
    },
    (id, signal, source, retained) =>
      new Promise<LandscapeAssets>((resolve, reject) => {
        const image = { close: vi.fn() } as unknown as ImageBitmap
        const terrain = typeof retained === 'function' ? { ...clearHorizon } : retained!
        loads.push({
          signal,
          mask: terrain,
          width: source![1],
          finish() {
            try {
              if (typeof retained === 'function') void retained(id, signal)
              resolve({ id, image, mask: terrain })
            } catch (error) {
              image.close()
              reject(error)
            }
          },
          fail: () => reject(new Error('Download')),
          close: vi.mocked(image.close),
        })
      }),
    { load: mask, discard: vi.fn() },
  )
  return { controller, loads, hold, apply, mask }
}

it('keeps a session breeze behind the prairie and system preferences without a reload', async () => {
  let reduced = false
  const { controller, loads, mask, apply, hold } = setup(8192, () => reduced)
  expect(controller.id).toBe(prairie)
  expect(controller.grassMotionIntent).toBeNull()
  expect(controller.grassMotion).toBe(false)
  controller.setGrassMotion(true)
  expect(controller.grassMotion).toBe(true)
  reduced = true
  expect(controller.grassMotion).toBe(false)
  expect(controller.grassMotionIntent).toBe(true)
  reduced = false
  expect(controller.grassMotion).toBe(true)
  expect(loads).toHaveLength(0)
  expect(mask).not.toHaveBeenCalled()
  expect(apply).not.toHaveBeenCalled()
  expect(hold).not.toHaveBeenCalled()
  controller.switchTo(valley)
  loads[0]!.finish()
  await Promise.resolve()
  expect(controller.grassMotion).toBe(false)
  expect(controller.grassMotionIntent).toBe(true)
  controller.switchTo(prairie)
  loads[1]!.finish()
  await Promise.resolve()
  expect(controller.grassMotion).toBe(true)
  const fresh = setup().controller
  expect(fresh.grassMotionIntent).toBeNull()
  expect(fresh.grassMotion).toBe(false)
  controller.setGrassMotion(false)
  expect(controller.grassMotionIntent).toBe(false)
  expect(controller.grassMotion).toBe(false)
})

it('keeps a suggested breeze behind local motion and terrain constraints', async () => {
  let reduced = true
  const { controller, loads } = setup(8192, () => reduced)
  expect(controller.grassMotionSuggestion).toBeUndefined()
  controller.setGrassMotionSuggestion(true)
  expect(controller.grassMotion).toBe(false)
  expect(controller.grassMotionIntent).toBe(true)
  reduced = false
  expect(controller.grassMotion).toBe(true)
  const saved = controller.grassMotionSuggestion
  controller.setGrassMotionSuggestion(undefined)
  expect(controller.grassMotion).toBe(false)
  expect(controller.grassMotionIntent).toBeNull()
  controller.setGrassMotionSuggestion(saved)
  expect(controller.grassMotion).toBe(true)
  controller.switchTo(valley)
  loads[0]!.finish()
  await Promise.resolve()
  expect(controller.grassMotion).toBe(false)
  expect(controller.grassMotionIntent).toBe(true)
})

it('keeps prior local breeze choices out of the scenario and records new edits', () => {
  const { controller } = setup()
  controller.setGrassMotion(true)
  controller.setGrassMotionSuggestion(null)
  expect(controller.grassMotionIntent).toBeNull()
  controller.setGrassMotionSuggestion(false)
  expect(controller.grassMotion).toBe(true)
  expect(controller.grassMotionIntent).toBe(false)
  controller.setGrassMotionSuggestion(true)
  controller.setGrassMotion(false)
  expect(controller.grassMotionSuggestion).toBe(false)
  expect(controller.grassMotionIntent).toBe(false)
  controller.setGrassMotionSuggestion(true)
  expect(controller.grassMotion).toBe(false)
  expect(controller.grassMotionIntent).toBe(true)
  controller.setGrassMotionSuggestion(undefined)
  expect(controller.grassMotionIntent).toBe(false)
})

it('publishes one coherent selection after rapid changes and releases abandoned images', async () => {
  const { controller, loads, hold, apply } = setup()
  const start = vi.fn()
  controller.navigate(valley, start)
  controller.switchTo(prairie)
  expect(loads[0]!.signal.aborted).toBe(true)
  controller.switchTo(valley)
  loads[0]!.finish()
  await Promise.resolve()
  expect(controller.id).toBe(prairie)
  expect(controller.pending).toBe(valley)
  expect(apply).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
  expect(loads[0]!.close).toHaveBeenCalledOnce()
  loads[1]!.finish()
  await Promise.resolve()
  expect(controller.id).toBe(valley)
  expect(controller.pending).toBeNull()
  expect(hold.mock.calls).toEqual([[true], [false], [true], [false]])
  expect(loads[1]!.close).not.toHaveBeenCalled()
  expect(apply).toHaveBeenCalledOnce()
  controller.switchTo(valley, start)
  expect(start).toHaveBeenCalledOnce()
  expect(loads).toHaveLength(2)
})

it('changes the displayed tier without holding time or publishing fresh observer terrain', async () => {
  const { controller, loads, apply, mask, hold } = setup()
  controller.switchTo(valley)
  loads[0]!.finish()
  await Promise.resolve()
  expect(controller.activeQuality).toBe('high')
  hold.mockClear()
  controller.setQuality('compact')
  expect(controller.qualityChange).toBe(true)
  expect(controller.quality).toBe('compact')
  expect(controller.activeQuality).toBe('high')
  expect(loads[1]!.width).toBe(4096)
  expect(loads[1]!.mask).toBe(loads[0]!.mask)
  loads[1]!.finish()
  await Promise.resolve()
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ id: valley }), undefined)
  expect(controller.qualityChange).toBe(false)
  expect(controller.activeQuality).toBe('compact')
  expect(hold).not.toHaveBeenCalled()
  expect(mask).toHaveBeenCalledOnce()
  controller.switchTo(prairie)
  loads[2]!.finish()
  await Promise.resolve()
  expect(controller.quality).toBe('compact')
  expect(controller.activeQuality).toBe('compact')
  controller.switchTo(valley)
  expect(loads[3]!.width).toBe(4096)
  expect(loads[3]!.mask).not.toBe(loads[0]!.mask)
  controller.cancel()
})

it('retains the applied preference on failed or superseded upgrades, including during navigation', async () => {
  const { controller, loads, hold, apply } = setup()
  controller.setQuality('compact')
  controller.switchTo(valley)
  loads[0]!.finish()
  await Promise.resolve()
  hold.mockClear()
  controller.setQuality('high')
  loads[1]!.fail()
  await Promise.resolve()
  expect(controller.failure).toBe(valley)
  expect(controller.quality).toBe('compact')
  expect(controller.qualityChange).toBe(true)
  controller.retry()
  expect(controller.quality).toBe('high')
  controller.setQuality('compact')
  expect(loads[2]!.signal.aborted).toBe(true)
  loads[2]!.finish()
  await Promise.resolve()
  expect(loads[2]!.close).toHaveBeenCalledOnce()
  expect(controller.pending).toBeNull()
  expect(controller.failure).toBeNull()
  expect(hold).not.toHaveBeenCalled()
  expect(apply).toHaveBeenCalledOnce()
  controller.setQuality('high')
  controller.navigate(prairie, vi.fn())
  expect(loads[3]!.signal.aborted).toBe(true)
  expect(controller.qualityChange).toBe(false)
  loads[4]!.finish()
  await Promise.resolve()
  expect(controller.quality).toBe('compact')
  expect(hold.mock.calls).toEqual([[true], [false]])
})

function outOfMemory(): never {
  throw new LandscapeAllocationError()
}

it('falls back once on allocation failure, keeping the validated mask and original request', async () => {
  const { controller, loads, hold, apply, mask } = setup()
  const ready = vi.fn()
  apply.mockImplementationOnce(outOfMemory)
  controller.switchTo(valley, ready)
  loads[0]!.finish()
  await Promise.resolve()
  expect(controller.pending).toBe(valley)
  expect(controller.id).toBe(prairie)
  expect(loads[0]!.close).toHaveBeenCalledOnce()
  expect(loads[1]!.width).toBe(4096)
  expect(loads[1]!.mask).toBe(loads[0]!.mask)
  expect(hold.mock.calls).toEqual([[true]])
  expect(ready).not.toHaveBeenCalled()
  loads[1]!.finish()
  await Promise.resolve()
  expect(ready).toHaveBeenCalledOnce()
  expect(mask).toHaveBeenCalledOnce()
  expect(controller.id).toBe(valley)
  expect(controller.quality).toBe('auto')
  expect(controller.activeQuality).toBe('compact')
  expect(controller.fallback).toBe(true)
  apply.mockImplementationOnce(outOfMemory)
  controller.setQuality('high')
  loads[2]!.finish()
  await Promise.resolve()
  expect(loads[2]!.close).toHaveBeenCalledOnce()
  expect(loads).toHaveLength(3)
  expect(controller.activeQuality).toBe('compact')
  expect(controller.fallback).toBe(true)
  expect(hold.mock.calls).toEqual([[true], [false]])
  controller.setQuality('compact')
  expect(controller.fallback).toBe(false)
})

it('does not retry the smaller texture when allocation fails twice', async () => {
  const { controller, loads, hold, apply } = setup()
  apply.mockImplementation(outOfMemory)
  controller.switchTo(valley)
  loads[0]!.finish()
  await Promise.resolve()
  loads[1]!.finish()
  await Promise.resolve()
  expect(loads).toHaveLength(2)
  expect(loads[1]!.close).toHaveBeenCalledOnce()
  expect(controller.failure).toBe(valley)
  expect(controller.failureHint).toContain('graphics memory')
  expect(controller.id).toBe(prairie)
  expect(controller.fallback).toBe(false)
  expect(hold.mock.calls).toEqual([[true], [false]])
})

it('cancels a compact fallback when a fresh valley selection supersedes navigation', async () => {
  const { controller, loads, apply, hold } = setup()
  apply.mockImplementationOnce(outOfMemory)
  const ready = vi.fn()
  controller.navigate(valley, ready)
  loads[0]!.finish()
  await Promise.resolve()
  controller.switchTo(valley)
  expect(loads[1]!.signal.aborted).toBe(true)
  loads[1]!.finish()
  loads[2]!.finish()
  await Promise.resolve()
  expect(loads[1]!.close).toHaveBeenCalledOnce()
  expect(ready).not.toHaveBeenCalled()
  expect(controller.id).toBe(valley)
  expect(controller.activeQuality).toBe('high')
  expect(controller.fallback).toBe(false)
  expect(hold.mock.calls).toEqual([[true], [false]])
})

it('preserves the requested tier on a limited device, without attempting an impossible upload', async () => {
  const { controller, loads, hold } = setup(4096)
  controller.switchTo(valley)
  expect(loads[0]!.width).toBe(4096)
  loads[0]!.finish()
  await Promise.resolve()
  controller.setQuality('high')
  expect(controller.quality).toBe('high')
  expect(controller.activeQuality).toBe('compact')
  expect(controller.fallback).toBe(true)
  expect(loads).toHaveLength(1)
  expect(hold.mock.calls).toEqual([[true], [false]])
})

it.each(['mask', 'upload'])(
  'keeps the current landscape and delays setup until a successful retry after %s failure',
  async (step) => {
    const { controller, loads, mask, apply, hold } = setup()
    const setupMap = vi.fn()
    const failing = step === 'mask' ? mask : apply
    failing.mockImplementationOnce(() => {
      throw new Error(step)
    })
    controller.switchTo(valley, setupMap)
    loads[0]!.finish()
    await Promise.resolve()
    expect(loads[0]!.close).toHaveBeenCalledOnce()
    expect(controller.failure).toBe(valley)
    expect(controller.id).toBe(prairie)
    expect(hold).toHaveBeenLastCalledWith(false)
    expect(setupMap).not.toHaveBeenCalled()
    controller.retry()
    loads[1]!.finish()
    await Promise.resolve()
    expect(controller.id).toBe(valley)
    expect(mask).toHaveBeenLastCalledWith(valley, loads[1]!.signal)
    expect(setupMap).toHaveBeenCalledOnce()
    expect(controller.failure).toBeNull()
  },
)
it('does not install or retry an interrupted navigation once dismissed', async () => {
  const { controller, loads, apply, hold } = setup()
  const next = vi.fn()
  controller.navigate(valley, next)
  controller.interrupt()
  expect(controller.failure).toBe(valley)
  expect(hold.mock.calls).toEqual([[true]])
  controller.cancel()
  controller.cancel()
  loads[0]!.finish()
  await Promise.resolve()
  controller.retry()
  expect(loads).toHaveLength(1)
  expect(next).not.toHaveBeenCalled()
  expect(apply).not.toHaveBeenCalled()
  expect(hold.mock.calls).toEqual([[true], [false]])
})
it('holds a failed navigation through retry, graphics loss and final publication', async () => {
  const { controller, loads, hold } = setup()
  const clock = new Playback(0)
  clock.setTransport(true, 10, 0)
  clock.present(2.25)
  let now = 250
  hold.mockImplementation((active: boolean) => {
    if (active) clock.hold('landscape', now)
    else clock.release('landscape', now)
  })
  const commit = vi.fn(() => {
    expect(controller.id).toBe(valley)
    expect(clock.running).toBe(false)
  })
  controller.navigate(valley, commit)
  loads[0]!.fail()
  await Promise.resolve()
  now += 2000
  expect(clock.seconds(now)).toBe(2.25)
  controller.retry()
  clock.hold('graphics', now)
  controller.interrupt()
  expect(loads[1]!.signal.aborted).toBe(true)
  clock.release('graphics', now + 100)
  now += 2000
  expect(clock.seconds(now)).toBe(2.25)
  controller.retry()
  loads[1]!.finish()
  await Promise.resolve()
  expect(hold.mock.calls).toEqual([[true]])
  expect(commit).not.toHaveBeenCalled()
  loads[2]!.finish()
  await Promise.resolve()
  expect(commit).toHaveBeenCalledOnce()
  expect(hold.mock.calls).toEqual([[true], [false]])
  expect(clock.seconds(now + 100)).toBeCloseTo(3.25)
})
it('hands off a failed navigation to a newer transition and keeps independent holds', async () => {
  const { controller, loads, hold } = setup()
  const clock = new Playback(0)
  hold.mockImplementation((active: boolean) => {
    if (active) clock.hold('landscape', 0)
    else clock.release('landscape', 100)
  })
  const old = vi.fn()
  const next = vi.fn()
  controller.navigate(valley, old)
  loads[0]!.fail()
  await Promise.resolve()
  controller.navigate(valley, next)
  expect(hold.mock.calls).toEqual([[true]])
  clock.hold('hidden', 50)
  controller.switchTo(prairie)
  expect(hold.mock.calls).toEqual([[true], [false]])
  expect(clock.running).toBe(false)
  clock.release('hidden', 200)
  expect(clock.running).toBe(true)
  loads[1]!.finish()
  await Promise.resolve()
  controller.retry()
  expect(loads).toHaveLength(2)
  expect(old).not.toHaveBeenCalled()
  expect(next).not.toHaveBeenCalled()
  expect(controller.id).toBe(prairie)
})
it('keeps the displayed frame across overlapping landscape and numerical holds', () => {
  const clock = new Playback(0)
  clock.setTransport(true, 5, 0)
  clock.present(1.125)
  clock.hold('landscape', 250)
  clock.hold('numerical', 260)
  clock.release('landscape', 630)
  expect(clock.seconds(740)).toBe(1.125)
  clock.release('numerical', 740)
  expect(clock.seconds(840)).toBeCloseTo(1.625)
})
it('uses the requested landscape only for explicit ground framing', () => {
  const source = { azimuthDeg: 350, altitudeDeg: 40 }
  expect(landscapeView(source, prairie)).toEqual(landscapeView(source))
  expect(landscapeView(source, valley)).toEqual({ azimuth: 170, altitude: 4, fov: 36 })
})
