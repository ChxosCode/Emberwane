// The C.5.4.2 capture and timing runners share all sampler settings.
// Pattern trials isolate placement at the unchanged Fixed sample count.
import { adaptiveSettings, patterns, samplers } from './adaptive.ts'
import { horizons, motionCases, stillScenes, type Variant } from './reconstructionEvidence.ts'
import type { Marcher, Pattern } from '../../../src/renderer/clouds/adaptive.ts'

export const timingScenes = ['CL02', 'CL03', 'CL06', 'CL11', 'CL18', 'CL22', 'CL24', 'CL31', 'CL33']
export const repeatSampling = new Set(['CL18', 'CL24', 'CL33'])
export const timedSamplers = ['fixed', 'distance', 'adaptive', 'skip', 'combined'] as const

export function samplingChoice(march: Marcher, pattern: Pattern = 'screen') {
  return { march, pattern, label: samplers[march] + ' · ' + patterns[pattern] }
}
export type SamplingChoice = ReturnType<typeof samplingChoice>

export function samplingState(v: SamplingChoice) {
  return {
    ...adaptiveSettings(),
    marchLeft: v.march,
    patternLeft: v.pattern,
    // A split allocation trial uses the same method on both halves.
    marchRight: v.march,
    patternRight: v.pattern,
    filterLeft: 'linear' as const,
    filterRight: 'linear' as const,
  }
}

export const samplingScenes = [
  ...stillScenes,
  'CL08',
  'CL15',
  'CL21',
  'CL31',
  'CL32',
  'CL33',
  'CL34',
  'CL35',
].sort()

export function samplingMotion(count: number) {
  return [
    ...motionCases(count),
    { id: 'CL33', from: -8, to: 8, pan: 0, cue: 'Isolated wisp · 8×' },
    { id: 'CL34', from: -8, to: 8, pan: 0, cue: 'Narrow opening · 8×' },
  ]
}

export type CaptureVariant = Variant & { sampling?: SamplingChoice }

export function samplingViews(
  id: string,
  floatSupported: boolean,
  motion: boolean,
): CaptureVariant[] {
  const choices = [samplingChoice('fixed'), samplingChoice('combined')]
  if (!motion)
    choices.push(samplingChoice('distance'), samplingChoice('adaptive'), samplingChoice('skip'))
  if (horizons[id])
    choices.push(
      samplingChoice('fixed', 'midpoint'),
      samplingChoice('fixed', 'direction'),
      samplingChoice('fixed', 'world'),
    )
  return choices.map((sampling) => ({
    sampling,
    filter: 'linear',
    format: floatSupported ? 'RGBA16F' : 'RGBA8',
    precision: 'auto',
    label: sampling.label,
  }))
}
