import { stepZoom, turn, wideFov, type FieldMinimum, type View } from './view'

/** Keyboard arrows and individual camera taps use the same angular scale. */
export function cameraTurnStep(fov: number, coarse: boolean) {
  return (coarse ? 15 : 5) * Math.min(1, fov / wideFov)
}

/** Keep nudges relative to the full-precision live camera, not the rounded field. */
export function cameraNudge(
  view: Readonly<View>,
  axis: keyof View,
  direction: -1 | 1,
  minimum: FieldMinimum,
  coarse: boolean,
) {
  const next = { ...view }
  if (axis === 'fov') stepZoom(next, direction * 3, minimum)
  else {
    const delta = direction * cameraTurnStep(view.fov, coarse)
    if (axis === 'azimuth') turn(next, delta, 0)
    else turn(next, 0, delta)
  }
  return next[axis]
}
