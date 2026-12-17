import { minFov, pan, zoom, stepZoom, type FieldMinimum, type PreviewRect, type View } from './view'

export function skyGestures(
  view: View,
  tap: (x: number, y: number, touch?: boolean) => void,
  preview: () => PreviewRect | null = () => null,
  minimum: () => FieldMinimum = () => minFov,
) {
  const pointers = new Map<number, { x: number; y: number }>()
  let moved = 0
  function span() {
    const [a, b] = pointers.values()
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  function pointerdown(event: PointerEvent) {
    if (event.button !== 0) return
    const canvas = event.currentTarget as HTMLCanvasElement
    canvas.setPointerCapture(event.pointerId)
    moved = pointers.size ? Infinity : 0
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }
  function pointermove(event: PointerEvent) {
    const drag = pointers.get(event.pointerId)
    if (!drag) return
    const oldSpan = span()
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y
    drag.x = event.clientX
    drag.y = event.clientY
    if (pointers.size > 1) {
      const length = span()
      if (oldSpan && length)
        zoom(
          view,
          (2 * Math.atan((Math.tan((view.fov * Math.PI) / 360) * oldSpan) / length) * 180) /
            Math.PI,
          minimum(),
        )
      return
    }
    const canvas = event.currentTarget as HTMLCanvasElement
    moved += Math.hypot(dx, dy)
    pan(view, dx, dy, preview()?.height ?? canvas.clientHeight)
  }
  function pointerup(event: PointerEvent) {
    if (pointers.delete(event.pointerId) && moved < 4)
      tap(event.clientX, event.clientY, event.pointerType === 'touch')
  }
  function lostpointercapture(event: PointerEvent) {
    pointers.delete(event.pointerId)
  }
  function wheel(event: WheelEvent) {
    if (event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
    stepZoom(view, event.deltaY * pixels * 0.055, minimum())
  }
  return { pointerdown, pointermove, pointerup, lostpointercapture, wheel }
}
