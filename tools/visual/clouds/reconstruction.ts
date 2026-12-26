import type { CloudFilter, Reconstruction } from '../../../src/renderer/clouds/reconstruction.ts'

export type Filter = CloudFilter
export type Precision = Reconstruction['precision']
export const filters: Record<Filter, string> = { encoded: 'Existing', linear: 'Linear' }

export interface ReconstructionSettings {
  filterLeft: Filter
  filterRight: Filter
  precision: Precision
}

export function reconstructionSettings(previous?: ReconstructionSettings): ReconstructionSettings {
  return {
    filterLeft: previous?.filterLeft ?? 'encoded',
    filterRight: previous?.filterRight ?? 'linear',
    precision: previous?.precision ?? 'auto',
  }
}

export function swapReconstruction(s: ReconstructionSettings) {
  const first = s.filterLeft
  s.filterLeft = s.filterRight
  s.filterRight = first
}

// Keep the other treatment ready even if the viewer is currently in solo.
export function chooseFilter(
  s: ReconstructionSettings,
  side: 'filterLeft' | 'filterRight',
  value: Filter,
) {
  s[side] = value
  s[side === 'filterLeft' ? 'filterRight' : 'filterLeft'] =
    value === 'linear' ? 'encoded' : 'linear'
}

export function filterDetail(filter: Filter, floating: boolean) {
  if (filter === 'encoded') return 'Blend first'
  return floating ? 'Direct' : 'Decode first'
}
