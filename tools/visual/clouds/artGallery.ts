import type { View } from '../../../src/observer/view.ts'
import { artNames, type Art } from './art.ts'
import { sequence, type Clip, type PeakTime } from './lightingSequence.ts'

export const artCandidates = [
  ['evolved', artNames.evolved],
  ['original-b', artNames['original-b'] + ' · Native'],
  ['current', artNames.current],
  ['revived', artNames.revived],
] as const satisfies readonly [Art, string][]

export const artStills = [
  'CL02',
  'CL01',
  'CL03',
  'CL04',
  'CL06',
  'CL07',
  'CL08',
  'CL17',
  'CL21',
  'CL22',
  'CL23',
  'CL24',
  'CL29',
  'CL39',
  'CL40',
  'CL41',
  'CL42',
  'CL43',
]
export const artClips: Clip[] = [
  { id: 'CL02', from: 0, to: 0, pan: 24, cue: 'Frozen weather · 12°/s pan' },
  { id: 'CL39', from: 0, to: 120, pan: 0, cue: 'Watch the underside move · 60×' },
  { id: 'CL22', from: -0.5, to: 0.5, pan: 0, crossing: true, cue: 'Geminid · 1×' },
]

// Add peaks to the shared timeline without making the meteor linger there.
// Each model samples these exact UTCs, even when its own peak differs.
export function artTimeline(clip: Clip, utcMs: number, view: View, peaks: PeakTime[]) {
  const count = 20
  const fps = clip.crossing ? 20 : 10
  const durationMs = (1000 * count) / fps
  const { positions, markers, key } = sequence(clip, utcMs, view.azimuth, count, peaks)
  const poses = positions.map((point, i) => ({
    ...view,
    ...point,
    atMs: clip.pan
      ? (1000 * i) / fps
      : ((point.utcMs - utcMs - 1000 * clip.from) * durationMs) / (1000 * (clip.to - clip.from)),
  }))
  if (poses.some((p) => p.atMs < 0 || p.atMs >= durationMs))
    throw Error('Measured peak falls outside the recorded passage')
  const cloudy = markers.find((m) => m.label === 'Cloudy peak')
  return {
    fps,
    durationMs,
    poses,
    key: cloudy?.index ?? key,
    markers: markers.map((m) => (m === cloudy ? { ...m, label: 'Evolved cloudy peak' } : m)),
  }
}
