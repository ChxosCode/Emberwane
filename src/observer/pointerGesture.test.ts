import { describe, expect, it, vi } from 'vitest'
import { createPointerGesture, tapTolerance } from './pointerGesture'
import { skyGestures } from './gestures'

const point = (pointerId: number, clientX: number, clientY = 0, button = 0) => ({
  pointerId,
  clientX,
  clientY,
  button,
})

describe('pointer intent', () => {
  it('measures travel from the original contact and never reinterprets a drag as a tap', () => {
    const g = createPointerGesture()
    expect(g.down(point(2, 0, 0, 2))).toBeNull()
    expect(g.active).toBe(false)
    expect(g.down(point(1, 40))).toBe('tap')
    for (const x of [42, 39, 41, 43]) expect(g.move(point(1, x))).toBeNull()
    expect(g.up(point(1, 39))).toBe('tap')
    g.down(point(1, 40))
    expect(g.move(point(1, 41))).toBeNull()
    expect(g.move(point(1, 40 + tapTolerance))).toEqual({
      kind: 'drag',
      dx: tapTolerance,
      dy: 0,
      first: true,
    })
    expect(g.move(point(1, 40))).toEqual({ kind: 'drag', dx: -tapTolerance, dy: 0, first: false })
    expect(g.up(point(1, 40))).toBe('drag')
    expect(g.active).toBe(false)
  })
  it('keeps a partial pinch inert through a new contact, cancellation and complete release', () => {
    const g = createPointerGesture()
    g.down(point(3, 10))
    expect(g.down(point(4, 30))).toBe('pinch')
    expect(g.move(point(4, 40))).toEqual({ kind: 'pinch', before: 20, after: 30, centerX: 25 })
    expect(g.up(point(4, 40))).toBe('pinch')
    expect(g.move(point(3, 80))).toBeNull()
    expect(g.down(point(5, 100))).toBeNull()
    expect(g.move(point(5, 90))).toBeNull()
    g.cancel(point(3, 80))
    expect(g.active).toBe(true)
    expect(g.up(point(5, 90))).toBeNull()
    expect(g.active).toBe(false)
    g.down(point(1, 60))
    g.reset()
    expect(g.up(point(1, 60))).toBeNull()
    expect(g.down(point(2, 15))).toBe('tap')
  })
  it('pinches zoom, a primary drag pans, and canceled, lost and secondary contacts cannot select', () => {
    const canvas = { clientHeight: 400, setPointerCapture: vi.fn() }
    const at = (id: number, x: number, button = 0) =>
      ({
        ...point(id, x, 0, button),
        currentTarget: canvas,
        pointerType: 'touch',
      }) as unknown as PointerEvent
    const view = { azimuth: 42, altitude: 20, fov: 60 }
    const tap = vi.fn(),
      navigate = vi.fn()
    const g = skyGestures(view, tap, undefined, undefined, navigate)
    g.pointerdown(at(1, 10, 2))
    expect(canvas.setPointerCapture).not.toHaveBeenCalled()
    g.pointerdown(at(1, 10))
    g.pointermove(at(1, 12))
    expect(view.azimuth).toBe(42)
    g.pointerup(at(1, 12))
    expect(tap).toHaveBeenCalledWith(12, 0, true)
    g.pointerdown(at(1, 10))
    g.pointerdown(at(2, 20))
    g.pointermove(at(2, 30))
    g.pointermove(at(2, 35))
    expect(view.fov).toBeLessThan(60)
    g.pointerup(at(2, 35))
    g.pointermove(at(1, 90))
    g.pointerup(at(1, 90))
    expect(view.azimuth).toBe(42)
    g.pointerdown(at(3, 30))
    g.pointermove(at(3, 40))
    g.pointermove(at(3, 50))
    g.pointercancel(at(3, 50))
    g.pointerdown(at(4, 20))
    g.lostpointercapture(at(4, 20))
    g.pointerup(at(4, 20))
    expect(view.azimuth).toBeLessThan(42)
    expect(navigate.mock.calls).toEqual([['zoom'], ['pan']])
    expect(tap).toHaveBeenCalledTimes(1)
  })
})
