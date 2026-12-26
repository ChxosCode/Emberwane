import type { OptimizationChoice } from '../../../src/renderer/clouds/optimization.ts'
import { candidate, control } from './optimization.ts'
import { compareRounds } from './reconstructionTiming.ts'

// Keep the same isolated axes as the stills gallery. Only candidate and
// optimizedShared deliberately change more than one axis of the control.
export const profiles = {
  control,
  candidate,
  optimized: { ...control, light: 'optimized' },
  shared: { ...control, air: 'shared' },
  optimizedShared: { ...control, light: 'optimized', air: 'shared' },
  incremental: { ...control, air: 'incremental' },
  contrast: { ...control, air: 'contrast' },
  distance: { ...control, air: 'distance' },
  adaptive: { ...control, light: 'adaptive' },
  hybrid: { ...control, light: 'hybrid' },
  refined: { ...control, light: 'refined' },
  shoulder: { ...control, highlight: 'shoulder' },
  source: { ...control, highlight: 'source' },
  midpoint: { ...control, placement: 'midpoint' },
  adaptiveSampler: { ...control, sampler: 'adaptive' },
  geometry: { ...control, sampler: 'geometry' },
  fixed: { ...control, sampler: 'fixed' },
} satisfies Record<string, OptimizationChoice>

export type Trial = keyof typeof profiles | 'clear'

export const scenes = [
  'CL02',
  'CL03',
  'CL04',
  'CL06',
  'CL11',
  'CL18',
  'CL22',
  'CL23',
  'CL24',
  'CL26',
  'CL30',
  'CL31',
  'CL32',
  'CL33',
]
const placements = ['CL02', 'CL18', 'CL24', 'CL31', 'CL32']
const bounds = ['CL18', 'CL24', 'CL33']
export const repeated = new Set(['CL03', 'CL23', ...bounds])

// Reverse alternate rounds to reduce drift. Additional default rounds
// focus on the candidate and skipping trials. Explicit profiles or
// repeat counts measure the entire selected set each time.
export function trialOrder(id: string, round: number, selected?: Trial[], repeatAll = false) {
  const trials: Trial[] = ['clear', 'control']
  if (selected) {
    trials.push(...selected.filter((t) => t !== 'control' && t !== 'clear'))
  } else {
    trials.push('candidate')
    const full = round === 0 || repeatAll
    if (bounds.includes(id)) trials.push('geometry', 'adaptiveSampler')
    if (placements.includes(id)) trials.push('midpoint')
    if (['CL03', 'CL06', 'CL22', 'CL23'].includes(id)) trials.push('optimizedShared')
    if (full) {
      if (['CL03', 'CL06', 'CL23'].includes(id)) trials.push('optimized', 'adaptive')
      if (['CL03', 'CL22', 'CL26'].includes(id)) trials.push('shared', 'incremental')
      if (['CL03', 'CL30'].includes(id)) trials.push('hybrid', 'refined')
      if (['CL11', 'CL23', 'CL26'].includes(id)) trials.push('contrast')
      if (id === 'CL23') trials.push('source', 'shoulder')
      if (id === 'CL30') trials.push('adaptive')
    }
  }
  return round % 2 ? trials.reverse() : trials
}

export const aggregate = compareRounds<keyof typeof profiles>
