import type { PreviewRect } from './view'

/** Leave space on the chosen side for the gap, Peak label and milliseconds.
 * A constrained editor can retain the position mark alone. */
export function editorPeakSide(x: number, preview: PreviewRect | null) {
  if (!preview || x < preview.left || x > preview.left + preview.width) return null
  if (preview.left + preview.width - x >= 116) return 'right'
  if (x - preview.left >= 116) return 'left'
  return null
}
