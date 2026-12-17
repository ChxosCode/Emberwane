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

export function previewRect(
  width: number,
  height: number,
  timeline: number,
  editor?: { leftInset: number; bottomInset: number; header: number },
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
