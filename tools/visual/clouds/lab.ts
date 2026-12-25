import { sampling } from '../../../src/renderer/clouds/sampling.ts'
import { placeRegion, type Weather } from '../../../src/simulation/clouds/weather.ts'
import { skyRay } from './weather.ts'
import type { View } from '../../../src/observer/view'

const { standard, reference } = sampling

// C selects the comparison. Only Reference changes more than one variable.
// Filter keeps four reads but moves them onto one bilinear footprint.
export const trials = {
  reference: {
    label: 'Reference',
    detail: 'Raise resolution, steps, shadow samples and lighting frequency together.',
    config: reference,
  },
  resolution: {
    label: 'Buffer',
    detail: 'Raise the buffer limit to 1280 px. Look for smaller grain at the same step count.',
    config: { ...standard, cap: reference.cap },
  },
  steps: {
    label: 'Steps',
    detail:
      'Raise the step limit to 80. Each group still spans six steps, so more groups can receive light.',
    config: { ...standard, steps: reference.steps },
  },
  shadows: {
    label: 'Shadows',
    detail: 'Sample five positions toward the light instead of one. Compare the shaded sides.',
    config: { ...standard, shadows: reference.shadows },
  },
  lighting: {
    label: 'Lighting',
    detail: 'Shade every occupied step instead of grouping six. Check the detail in bright edges.',
    config: { ...standard, group: 1 },
  },
  filter: {
    label: 'Filter',
    detail:
      'Collapse the four filter taps to the center. Compare thin edges and grain during motion.',
    config: { ...standard, radius: 0 },
  },
} as const
export type Trial = keyof typeof trials

export const notes: Record<string, string> = {
  CL01: 'Follow the illuminated low cloud edges and the high streaks toward the sunset.',
  CL02: 'Check the two isolated wisps above the central bank and the squared faces on the right.',
  CL03: 'Follow the horizontal bands above the mountain ridge and the boundaries of the opening.',
  CL04: 'Compare the silhouette of the low bank against the pink high clouds.',
  CL05: 'Check the ends of the high streaks against the brightening sky.',
  CL06: 'Find the faint vertical streak below and left of the Moon at the edge of the gap.',
  CL07: 'Follow the lower edge of the aurora behind the dark bank. Look for stars in the gaps.',
  CL08: 'Compare Clear and Clouds at the flash. Check the sky and the meadow separately.',
  CL09: 'Look for obscuration in the star field. Compare this same weather in City glow.',
  CL10: 'Compare the light on the cloud bases with Rural night.',
  CL11: 'Inspect the underside for repetitive texture and continuity toward the ridge.',
  CL12: 'Clear control. The visible sky should match across sampling profiles.',
  CL13: 'Look at the spacing, shapes and shaded gaps between connected cells.',
  CL14: 'Look for a continuous translucent veil and gradual changes in opacity.',
  CL15: 'A single authored cloud at zero generated coverage isolates its silhouette and base.',
}

// Fixed angular targets keep the local-edit workload independent of viewport and DPR.
export function withRegions(field: Weather, view: View, at: number, count: 1 | 8) {
  let w = field
  for (let i = 0; i < count; i++) {
    const angle = (i * 2 * Math.PI) / 7
    const ray = skyRay({
      ...view,
      azimuth: view.azimuth + (i ? 29 * Math.cos(angle) : 0),
      altitude: view.altitude + (i ? 12 * Math.sin(angle) : 0),
    })
    w = placeRegion(w, 'low', i % 2 ? 'clearing' : 'cloud', ray, at)
  }
  return w
}
