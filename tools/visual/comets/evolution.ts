import type { CometActivity } from '../../../src/astronomy/comets/activity'

export { comaProfile } from '../../../src/astronomy/comets/coma'

// Separate from the integrated coma photometry. Only the C.2.1 template
// uses the dust gain. The evolving methods share the plasma gain.
export function tailLight(a: CometActivity) {
  const hale = a.id === 'hale-bopp',
    fan = a.id === 'mcnaught'
  return {
    dust: (fan ? 0.84 : hale ? 0.66 : 0.39) * a.dustActivity,
    plasma: (fan ? 0.06 : hale ? 0.56 : 0.094) * a.gasActivity,
  }
}
