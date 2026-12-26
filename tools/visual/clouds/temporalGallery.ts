import type { TemporalProfile } from '../../../src/renderer/clouds/temporal.ts'
import type { View } from '../../../src/observer/view.ts'
import type { PeakTime } from './lightingSequence.ts'
import { cameraPose } from './spatial.ts'
import type { Pose } from './spatialGallery.ts'
import { labels } from './temporal.ts'

export const temporalLabels = {
  linear: 'Linear · 384',
  camera: 'Camera · 384',
  detail: 'Detailed · 512',
  smooth: 'Smooth · 384',
  sequence: 'Sequence · 384',
  wind: 'Wind · 384',
  dense: 'Dense · Luminous',
} as const satisfies Record<TemporalProfile | 'dense', string>

const tracks = {
  pan: 'Frozen pan',
  diagonal: 'Diagonal reversal',
  zoom: 'Zoom and abrupt change',
  weather: 'Moving weather',
  crossing: 'Geminid crossing',
  flash: 'Twin fireballs',
}
export type Track = keyof typeof tracks
export interface TemporalClip {
  id: string
  track: Track
}
export const temporalClips: TemporalClip[] = [
  { id: 'CL24', track: 'pan' },
  { id: 'CL24', track: 'diagonal' },
  { id: 'CL24', track: 'zoom' },
  { id: 'CL31', track: 'pan' },
  { id: 'CL18', track: 'pan' },
  { id: 'CL03', track: 'weather' },
  { id: 'CL32', track: 'weather' },
  { id: 'CL34', track: 'weather' },
  { id: 'CL06', track: 'crossing' },
  { id: 'CL22', track: 'crossing' },
  { id: 'CL08', track: 'flash' },
]
export const isTemporal = (profile: TemporalProfile) =>
  profile === 'camera' || profile === 'sequence' || profile === 'wind'

function parseList<T extends string>(value: string | undefined, allowed: T[]) {
  if (value === undefined) return
  const ids = value.split(',') as T[]
  if (new Set(ids).size !== ids.length || !ids.every((id) => allowed.includes(id)))
    throw Error('Choose unique values from ' + allowed.join(', '))
  return ids
}

export function selectTracks(value?: string) {
  const selected = parseList(value, Object.keys(tracks) as Track[])
  return temporalClips.filter((c) => !selected || selected.includes(c.track))
}

export function selectProfiles(value?: string) {
  const selected = parseList(value, Object.keys(labels) as TemporalProfile[])
  if (selected && (selected.length < 2 || !selected.includes('linear')))
    throw Error('Include linear and at least one other method for a matched comparison')
  return selected
}

// One fixed sky per camera track. Subtle camera changes stay inside the
// motion budget. A final zoom jump deliberately forces a fresh draw.
export function temporalPlan(
  c: TemporalClip,
  utcMs: number,
  view: View,
  count: number,
  peaks: PeakTime[],
  selected?: TemporalProfile[],
) {
  if (!Number.isInteger(count) || count % 2 || count < 6 || count > 48)
    throw Error('Use an even frame count from 6 to 48')
  const { id, track } = c
  const frozen = track === 'pan' || track === 'diagonal' || track === 'zoom'
  const profiles: TemporalProfile[] =
    selected ??
    (frozen ? ['linear', 'camera', 'detail', 'smooth'] : ['linear', 'camera', 'sequence', 'wind'])
  const suffix = track === 'diagonal' ? 'D' : track === 'zoom' ? 'Z' : ''
  const plan = {
    id: id + suffix,
    track,
    cue: tracks[track],
    frozen,
    profiles,
    fps: 10,
    denseSequence: track === 'pan',
  }
  const center = count / 2
  if (frozen) {
    const timeline: Pose[] = Array.from(
      { length: count + Number(track === 'diagonal') },
      (_, i) => {
        let pose: View
        if (track === 'pan') pose = cameraPose(view, 'pan', i - center, 0.75, 320)
        else if (track === 'diagonal')
          pose = cameraPose(view, 'diagonal', (16 * Math.min(i, count - i)) / count, 1, 320)
        else pose = { ...view, fov: view.fov * (i === count - 1 ? 0.55 : 1.02 ** (center - i)) }
        return { ...pose, utcMs }
      },
    )
    return {
      ...plan,
      key: center,
      timeline,
      markers:
        track === 'pan'
          ? []
          : [
              { index: center, label: track === 'zoom' ? 'Reference zoom' : 'Turn' },
              { index: timeline.length - 1, label: track === 'zoom' ? 'Jump' : 'Return' },
            ],
    }
  }
  if (
    track === 'crossing' &&
    (peaks.length !== 3 ||
      peaks.some((p) => !Number.isFinite(p.utcMs) || Math.abs(p.utcMs - utcMs) > 100))
  )
    throw Error('Missing meteor peaks')
  // Dates stay fractional at the worker's actual event instants. Insert
  // them into the advancing sequence, never seek back to take a picture.
  const times = new Set(Array.from({ length: count }, (_, i) => utcMs + ((i - center) * 1000) / 30))
  const marks =
    track === 'crossing' ? peaks : [{ label: track === 'flash' ? 'Flash' : 'Key moment', utcMs }]
  for (const t of marks) times.add(t.utcMs)
  const ordered = [...times].sort((a, b) => a - b)
  return {
    ...plan,
    key: ordered.indexOf(utcMs),
    timeline: ordered.map((t) => ({ ...view, utcMs: t })),
    markers: marks.map((m) => ({ index: ordered.indexOf(m.utcMs), label: m.label })),
  }
}
