import type { PathGuide } from './flights'
import type { PreviewRect } from './view'

/** Flight positions are percentages of the whole canvas. On the current
 * straight trajectories the lower endpoint bounds the complete visible arc.
 * A clipped endpoint leaves too little information to move the overlay. */
export function clearsReadout(
  guide: PathGuide | undefined,
  entryId: string,
  canvasHeight: number,
  stripTop: number,
  peakBottom: number,
) {
  if (!guide?.selected || guide.id !== entryId || !guide.begin || !guide.end) return false
  const pathBottom = (Math.max(guide.begin.y, guide.end.y) * canvasHeight) / 100
  return Math.max(pathBottom, peakBottom) + 8 <= stripTop
}

/** Leave space on the chosen side for the gap, Peak label and milliseconds.
 * A constrained editor can retain the position mark alone. */
export function editorPeakSide(x: number, preview: PreviewRect | null) {
  if (!preview || x < preview.left || x > preview.left + preview.width) return null
  if (preview.left + preview.width - x >= 116) return 'right'
  if (x - preview.left >= 116) return 'left'
  return null
}
