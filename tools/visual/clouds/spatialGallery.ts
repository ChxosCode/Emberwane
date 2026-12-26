import type { View } from '../../../src/observer/view.ts'
import { type Clip, type PeakTime, sequence } from './lightingSequence.ts'
import { marks, panCrops } from './optimizationGallery.ts'
import { stillScenes } from './reconstructionEvidence.ts'
import { cameraPose } from './spatial.ts'
import { profiles, type Profile } from './spatialTiming.ts'

const titles = {
  control: 'Configuration B',
  candidate: 'Candidate',
  midpoint: 'Midpoint',
  jitter25: 'Screen 25%',
  jitter50: 'Screen 50%',
  jitter75: 'Screen 75%',
  blue: 'Blue noise 100%',
  blue75: 'Blue noise 75%',
  direction: 'Directional 100%',
  adaptive: 'Adaptive',
  edge: 'Edge-aware',
  refine: 'Selective refinement',
  width448: '448 · Fixed texel',
  width384: '384 · Fixed texel',
  width320: '320 · Fixed texel',
  angular384: '384 · Angular',
  linear384: 'Candidate · Linear',
  luminous: 'Luminous',
  radiant: 'Radiant',
} satisfies Record<Profile, string>
const look = (key: Profile) => ({ key, choice: profiles[key], label: titles[key] })
export const dense = {
  key: 'dense',
  choice: profiles.control,
  label: 'Dense B',
  dense: true,
} as const
export const stillIds = [...stillScenes, 'CL08', 'CL31', 'CL32', 'CL33', 'CL34'].sort()
export const towerCrop = { x: 240, y: 80, width: 800, height: 470 }
export function cropFor(id: string) {
  if (id === 'CL33' || id === 'CL34') return { x: 476, y: 300, width: 328, height: 200 }
  return panCrops[id] ?? { x: 0, y: 0, width: 1280, height: 640 }
}

export function stillLooks(id: string) {
  const keys: Profile[] = ['control', 'candidate']
  if (panCrops[id])
    keys.push('jitter25', 'jitter50', 'jitter75', 'midpoint', 'blue', 'blue75', 'direction')
  if (panCrops[id] || ['CL03', 'CL06', 'CL22', 'CL26', 'CL30', 'CL33', 'CL34'].includes(id))
    keys.push('adaptive', 'edge', 'refine')
  if (panCrops[id] || ['CL03', 'CL06', 'CL22', 'CL33', 'CL34'].includes(id))
    keys.push('width448', 'width384', 'width320', 'angular384', 'linear384')
  if (id === 'CL23') keys.push('luminous', 'radiant')
  return keys.map(look)
}

export function stillMoments(id: string, utcMs: number, view: View) {
  const positions = marks(id, utcMs)
  if (!positions.length) positions.push({ label: '', utcMs })
  const result = positions.map((t) => ({
    ...t,
    view,
    id: t.utcMs === utcMs ? id : id + '-' + (8 + (t.utcMs - utcMs) / 1000) + 's',
  }))
  if (id === 'CL23')
    result.push({ label: 'Edge · 18° field', utcMs, id: 'CL23Z', view: { ...view, fov: 18 } })
  return result
}

type Track = 'classic' | 'subpixel' | 'diagonal' | 'zoom' | 'weather' | 'crossing' | 'passage'
export interface SpatialClip {
  id: string
  track: Track
  suffix: string
  cue: string
}
export const spatialClips: SpatialClip[] = [
  ...Object.keys(panCrops).map((id) => ({
    id,
    track: 'classic' as const,
    suffix: '',
    cue: 'Frozen sky · 0.5° pan',
  })),
  ...['CL02', 'CL24', 'CL31'].map((id) => ({
    id,
    track: 'subpixel' as const,
    suffix: 'S',
    cue: 'Matched pan · ¼, ½ and 1 texel',
  })),
  { id: 'CL24', track: 'diagonal', suffix: 'D', cue: 'Pitch and yaw · reversal' },
  { id: 'CL24', track: 'zoom', suffix: 'Z', cue: 'Frozen sky · zoom in' },
  { id: 'CL03', track: 'weather', suffix: '', cue: 'Two layers · wind shear' },
  { id: 'CL32', track: 'weather', suffix: 'W', cue: 'Drift and evolution' },
  { id: 'CL28', track: 'weather', suffix: '', cue: 'Sunset into twilight' },
  { id: 'CL06', track: 'crossing', suffix: '', cue: 'Moonlit Geminid' },
  { id: 'CL22', track: 'crossing', suffix: '', cue: 'Geminid through a moving gap' },
  { id: 'CL23', track: 'passage', suffix: '', cue: 'Sun · Source, Luminous and Radiant' },
  { id: 'CL27', track: 'passage', suffix: '', cue: 'Moon · edge, cover and reopening' },
]
export type Pose = View & { utcMs: number }
export function clipPlan(
  c: SpatialClip,
  utcMs: number,
  view: View,
  count: number,
  peaks: PeakTime[] = [],
) {
  if (!Number.isInteger(count) || count < 8 || count > 48 || count % 2)
    throw Error('Use 8–48 even frames')
  const { id, track } = c
  const shots: (ReturnType<typeof look> | typeof dense)[] = [look('control'), look('candidate')]
  if (track === 'classic' && (id === 'CL24' || id === 'CL31')) {
    // Hold the grid fixed for placement. Then isolate the contribution of
    // resolution, footprint, blue placement and filtering to Candidate.
    shots.push(
      look('jitter50'),
      look('jitter75'),
      look('blue'),
      look('blue75'),
      look('direction'),
      look('width384'),
      look('angular384'),
      look('linear384'),
    )
  }
  if (track === 'subpixel') shots.push(dense)
  if (id === 'CL23') shots.push(look('luminous'), look('radiant'))
  const meta = { id: id + c.suffix, track, cue: c.cue, shots }
  if (track === 'weather' || track === 'passage' || track === 'crossing') {
    const crossing = track === 'crossing'
    const [from, to] = crossing
      ? [-0.5, 0.5]
      : id === 'CL23'
        ? [-8, 20]
        : id === 'CL27'
          ? [-8, 10]
          : id === 'CL28'
            ? [-900, 900]
            : [-8, 12]
    const clip: Clip = { id, from, to, cue: c.cue, pan: 0, ...(crossing && { crossing: true }) }
    const { positions, key, markers } = sequence(
      clip,
      utcMs,
      view.azimuth,
      count,
      crossing ? peaks : marks(id, utcMs),
    )
    return {
      ...meta,
      timeline: positions.map((t) => ({ ...view, ...t })),
      key,
      markers,
      fps: count / 2,
      frozen: false,
      texelSteps: [],
    }
  }
  // The primary control is 512 × 320. All profiles view the same angles.
  // Traverse the same directions in reverse at the same UTC for the
  // diagonal test. Normalized tracks use every phase of the display grid.
  const key = track === 'classic' || track === 'subpixel' ? count / 2 : 0
  const n = track === 'diagonal' ? count + 1 : count
  const texelSteps =
    track === 'subpixel'
      ? Array.from({ length: n - 1 }, (_, i) => [0.25, 0.5, 1][Math.floor((i * 3) / (n - 1))]!)
      : []
  const offsets = [0]
  for (const step of texelSteps) offsets.push(offsets.at(-1)! + step)
  const timeline = Array.from({ length: n }, (_, i) => {
    let pose: View
    if (track === 'classic') pose = { ...view, azimuth: view.azimuth + (i - key) * 0.5 }
    else if (track === 'subpixel')
      pose = cameraPose(view, 'pan', offsets[i]! - offsets[key]!, 1, 320)
    else if (track === 'diagonal')
      pose = cameraPose(view, 'diagonal', (Math.min(i, count - i) * 16) / count, 1, 320)
    else pose = cameraPose(view, 'zoom', (i * 16) / (count - 1), 1, 320)
    return { ...pose, utcMs }
  })
  return {
    ...meta,
    timeline,
    key,
    markers: [],
    fps: track === 'classic' ? 24 : count / 2,
    frozen: true,
    texelSteps,
  }
}
