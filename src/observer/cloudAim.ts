import { DEG, enuToHorizontal } from '../astronomy/frames'
import type { View } from './view'

// Invert the observer's upright perspective projection. Pointer coordinates
// use the full CSS viewport, independent of the GPU drawing-buffer cap.
export function aimDirection(view: View, x: number, y: number, width: number, height: number) {
  const k = Math.tan((view.fov * DEG) / 2)
  const a = view.azimuth * DEG,
    e = view.altitude * DEG
  const u = ((2 * x - width) * k) / height,
    v = ((height - 2 * y) * k) / height
  const forward = Math.cos(e) - v * Math.sin(e)
  return enuToHorizontal({
    x: Math.sin(a) * forward + Math.cos(a) * u,
    y: Math.cos(a) * forward - Math.sin(a) * u,
    z: Math.sin(e) + v * Math.cos(e),
  })
}
