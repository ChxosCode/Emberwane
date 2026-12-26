export type CloudFilter = 'encoded' | 'linear'
export interface Reconstruction {
  filters: readonly [CloudFilter, CloudFilter]
  precision: 'auto' | 'byte'
}

// IDs shared by the volume writer, composite and numerical probe.
// Only method 1 stores linear RGB. Alpha is direct transmission in all three.
export function filterMode(filter: CloudFilter, floating: boolean) {
  return filter === 'encoded' ? 0 : floating ? 1 : 2
}
