/** Angles in degrees. Azimuth increases clockwise from north. */
export interface View {
  azimuth: number
  altitude: number
  fov: number
}

export const initialView: Readonly<View> = { azimuth: 0, altitude: 24, fov: 72 }
export const minFov = 2
export const minInspectionFov = 1
// The demo, automatic flight framing and base trajectory sampling retain
// the original wide view. Below it, zoom changes proportionally.
export const wideFov = 30
export const maxFov = 108
export type FieldMinimum = typeof minFov | typeof minInspectionFov | typeof wideFov

export function wrap(angle: number) {
  return ((angle % 360) + 360) % 360
}

export function turn(view: View, horizontal: number, vertical: number) {
  view.azimuth = wrap(view.azimuth + horizontal)
  view.altitude = Math.max(0, Math.min(90, view.altitude + vertical))
}

export function zoom(view: View, fov: number, minimum: FieldMinimum = minFov) {
  view.fov = Math.max(minimum, Math.min(maxFov, fov))
}

/** Use one continuous, reversible scale for wheel and keyboard changes. */
export function stepZoom(view: View, delta: number, minimum: FieldMinimum = minFov) {
  const position = view.fov >= wideFov ? view.fov - wideFov : wideFov * Math.log(view.fov / wideFov)
  const next = position + delta
  zoom(view, next >= 0 ? wideFov + next : wideFov * Math.exp(next / wideFov), minimum)
}

export function projectionHeight(height: number, deckHeight: number) {
  if (!deckHeight) return Math.max(1, height)
  const h = height - deckHeight
  return Math.max(1, h - Math.min(58, 0.17 * h))
}

export function pan(view: View, dx: number, dy: number, height: number) {
  // Match the local angular scale at the center of the perspective projection.
  const degreesPerPixel = ((360 / Math.PI) * Math.tan((view.fov * Math.PI) / 360)) / height
  turn(view, -dx * degreesPerPixel, dy * degreesPerPixel)
}

/** The part of the full canvas reserved for the inspected sky, in CSS pixels. */
export interface PreviewRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

interface EditorInsets {
  leftInset: number
  bottomInset: number
  header: number
}

export function previewRect(
  width: number,
  height: number,
  timeline: number,
  editor?: EditorInsets,
): PreviewRect {
  const left = Math.max(0, Math.min(editor?.leftInset ?? 0, width - 1))
  const bottom = height - Math.max(timeline, editor?.bottomInset ?? 0)
  const top = editor ? editor.header : bottom - projectionHeight(height, timeline)
  return {
    left,
    top: Math.max(0, top),
    width: Math.max(1, width - left),
    height: Math.max(1, bottom - top),
  }
}

/** Keep the last usable framing while an editor covers the sky. Its coordinates
 * belong to one viewport and cannot be reused after a resize or rotation. */
export function createInspectorPreview() {
  let previous: { width: number; height: number; rect: PreviewRect } | undefined
  const usable = (rect: PreviewRect) => rect.width >= 40 && rect.height >= 40
  return (width: number, height: number, timeline: number, editor?: EditorInsets) => {
    if (!width || !height) return previous?.rect ?? null
    let rect = previewRect(width, height, timeline, editor)
    if (!usable(rect)) {
      // A resize can be delivered before the media queries switch a side
      // rail into a bottom sheet. Discard that intermediate rail offset too.
      if (
        previous?.width === width &&
        previous.height === height &&
        previous.rect.left === rect.left
      )
        return previous.rect
      // With no matching view, frame between the header and playback row.
      // Even these can fill a magnified window, leaving only the canvas.
      if (editor)
        rect = previewRect(width, height, timeline, { ...editor, leftInset: 0, bottomInset: 0 })
      if (!usable(rect)) rect = { left: 0, top: 0, width, height }
    }
    const last = previous?.rect
    if (
      last &&
      last.left === rect.left &&
      last.top === rect.top &&
      last.width === rect.width &&
      last.height === rect.height
    )
      rect = last
    previous = { width, height, rect }
    return rect
  }
}
