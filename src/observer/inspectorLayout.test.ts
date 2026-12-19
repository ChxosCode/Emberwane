import { describe, it, expect } from 'vitest'
import { draggedSize } from './useInspectorLayout'
import {
  createInspectorPreview,
  minFov,
  minInspectionFov,
  previewRect,
  wideFov,
  type FieldMinimum,
} from './view'
import { skyGestures } from './gestures'

describe('inspection editors', () => {
  it('snaps in either direction without skipping sizes or responding to small drags', () => {
    expect(draggedSize('intermediate', -24)).toBe('expanded')
    expect(draggedSize('intermediate', 23)).toBe('intermediate')
    expect(draggedSize('expanded', 200)).toBe('intermediate')
    expect(draggedSize('intermediate', 100)).toBe('collapsed')
    expect(draggedSize('collapsed', -30)).toBe('intermediate')
    expect(draggedSize('collapsed', 40)).toBe('collapsed')
    expect(draggedSize('expanded', -40)).toBe('expanded')
  })
  it('uses the timeline just once and accounts for either axis of an editor', () => {
    expect(previewRect(390, 844, 54, { leftInset: 0, bottomInset: 430, header: 54 })).toEqual({
      left: 0,
      top: 54,
      width: 390,
      height: 360,
    })
    expect(previewRect(844, 390, 54, { leftInset: 360, bottomInset: 0, header: 54 })).toEqual({
      left: 360,
      top: 54,
      width: 484,
      height: 282,
    })
    expect(previewRect(1280, 800, 290)).toEqual({ left: 0, top: 58, width: 1280, height: 452 })
    expect(previewRect(0, 0, 0)).toEqual({ left: 0, top: 0, width: 1, height: 1 })
  })
  it('keeps a covered preview only for the same viewport and editor side', () => {
    const measure = createInspectorPreview()
    const sheet = { header: 54, leftInset: 0, bottomInset: 430 }
    const expanded = { ...sheet, bottomInset: 1000 }
    const rail = { ...sheet, leftInset: 360, bottomInset: 0 }
    const initial = measure(390, 844, 54, sheet)
    expect(measure(390, 844, 54, expanded)).toBe(initial)
    expect(measure(0, 0, 0, expanded)).toBe(initial)
    expect(measure(390, 600, 54, expanded)).toEqual({ left: 0, top: 54, width: 390, height: 492 })
    expect(measure(844, 390, 54, rail)).toEqual({ left: 360, top: 54, width: 484, height: 282 })
    // The browser can resize first, then deliver the orientation change.
    measure(390, 844, 54, { ...rail, leftInset: 280 })
    expect(measure(390, 844, 54, expanded)).toEqual({ left: 0, top: 54, width: 390, height: 736 })
    expect(measure(390, 844, 54, sheet)).toEqual(initial)
  })
  it('never starts a covered study with a near-zero projection', () => {
    const measure = createInspectorPreview()
    expect(measure(0, 0, 0)).toBeNull()
    expect(measure(320, 200, 128, { header: 54, leftInset: 0, bottomInset: 200 })).toEqual({
      left: 0,
      top: 0,
      width: 320,
      height: 200,
    })
    const other = createInspectorPreview()
    expect(other(320, 200, 60, { header: 54, leftInset: 0, bottomInset: 200 })).toEqual({
      left: 0,
      top: 54,
      width: 320,
      height: 86,
    })
  })
  it('leaves browser zoom gestures unconsumed', () => {
    const view = { azimuth: 0, altitude: 45, fov: 60 }
    const gestures = skyGestures(view, () => {})
    for (const key of ['ctrlKey', 'metaKey'])
      gestures.wheel({ [key]: true, deltaY: 20 } as unknown as WheelEvent)
    expect(view.fov).toBe(60)
  })
  it('applies the current sky, inspection or demo limit to consecutive pinches', () => {
    const view = { azimuth: 0, altitude: 45, fov: 60 }
    let minimum: FieldMinimum = minFov
    let taps = 0
    const gestures = skyGestures(
      view,
      () => taps++,
      undefined,
      () => minimum,
    )
    const event = (pointerId: number, clientX: number) =>
      ({
        currentTarget: { setPointerCapture() {} },
        pointerId,
        clientX,
        clientY: 0,
        button: 0,
      }) as unknown as PointerEvent
    for (const limit of [minFov, minInspectionFov, wideFov] as const) {
      minimum = limit
      view.fov = 60
      gestures.pointerdown(event(1, 0))
      gestures.pointerdown(event(2, 10))
      gestures.pointermove(event(2, 1000))
      expect(view.fov).toBe(limit)
      gestures.pointerup(event(1, 0))
      gestures.pointerup(event(2, 1000))
    }
    expect(taps).toBe(0)
  })
})
