import { createPointerGesture } from './pointerGesture'
import { minFov, pan, zoom, stepZoom, type FieldMinimum, type PreviewRect, type View } from './view'

export function skyGestures(
  view: View,
  tap: (x: number, y: number, touch?: boolean) => void,
  preview: () => PreviewRect | null = () => null,
  minimum: () => FieldMinimum = () => minFov,
  navigate?: (intent: 'pan' | 'zoom') => void,
) {
  const gesture = createPointerGesture()
  let zooming = false

  function pointerdown(event: PointerEvent) {
    if (event.button !== 0) return
    const kind = gesture.down(event)
    if (kind === 'tap') zooming = false
    ;(event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId)
  }
  function pointermove(event: PointerEvent) {
    const move = gesture.move(event)
    if (!move) return
    if (move.kind === 'pinch') {
      if (!zooming) navigate?.('zoom')
      zooming = true
      zoom(
        view,
        (2 * Math.atan((Math.tan((view.fov * Math.PI) / 360) * move.before) / move.after) * 180) /
          Math.PI,
        minimum(),
      )
      return
    }
    if (move.first) navigate?.('pan')
    const canvas = event.currentTarget as HTMLCanvasElement
    pan(view, move.dx, move.dy, preview()?.height ?? canvas.clientHeight)
  }
  function pointerup(event: PointerEvent) {
    if (gesture.up(event) === 'tap')
      tap(event.clientX, event.clientY, event.pointerType === 'touch')
  }
  function wheel(event: WheelEvent) {
    if (event.ctrlKey || event.metaKey || !event.deltaY) return
    event.preventDefault()
    navigate?.('zoom')
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
    stepZoom(view, event.deltaY * pixels * 0.055, minimum())
  }
  return {
    pointerdown,
    pointermove,
    pointerup,
    pointercancel: gesture.cancel,
    lostpointercapture: gesture.cancel,
    wheel,
    reset: gesture.reset,
  }
}
