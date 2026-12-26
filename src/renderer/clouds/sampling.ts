// The low volume and light groups are independent. The high sheet has
// one sample at every quality. Caps are on the longest buffer dimension.
export interface Sampling {
  cap: number
  steps: number
  shadows: number
  group: number
  radius: number
}
export const sampling = {
  light: { cap: 420, steps: 12, shadows: 1, group: 6, radius: 0.73 },
  standard: { cap: 512, steps: 18, shadows: 1, group: 6, radius: 0.73 },
  fine: { cap: 1152, steps: 36, shadows: 3, group: 3, radius: 0.73 },
  reference: { cap: 1280, steps: 80, shadows: 5, group: 1, radius: 0.73 },
} as const satisfies Record<string, Sampling>

export type CloudPass = 'sky' | 'volume' | 'composite' | 'field'
