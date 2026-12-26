import type { LightingView } from './lighting.ts'

// First two entries match the proposed combined comparison. Include a
// common atmosphere for light comparisons and common lighting for air.
export const control: LightingView = { light: 'existing', air: 'existing' }
export const advanced: LightingView[] = [
  { light: 'hybrid', air: 'transport' },
  { light: 'analytical', air: 'transport' },
  { light: 'spatial', air: 'transport' },
]
export const stillViews: LightingView[] = [
  control,
  ...advanced,
  { light: 'existing', air: 'transport' },
  { light: 'hybrid', air: 'existing' },
  { light: 'hybrid', air: 'distance' },
]

// Intervals are measured in simulated seconds from each scene's key UTC.
// Two seconds of gallery playback per regular clip. The four crossing
// instants can be closer together than one frame. Preserve them exactly.
export const clips = [
  { id: 'CL02', from: 0, to: 0, pan: 24, cue: 'Frozen weather · 12°/s pan' },
  { id: 'CL16', from: 0, to: 120, pan: 0, cue: 'Growth without wind · 60×' },
  { id: 'CL28', from: -900, to: 900, pan: 0, cue: 'Sunset to twilight · 900×' },
  { id: 'CL27', from: -8, to: 12, pan: 0, cue: 'Lunar passage · 10×' },
  { id: 'CL22', from: 0, to: 20, pan: 0, cue: 'Drifting window · 10×' },
  { id: 'CL22', from: -0.5, to: 0.5, pan: 0, cue: 'Geminid through the window', crossing: true },
  { id: 'CL06', from: -0.5, to: 0.5, pan: 0, cue: 'Moonlit crossing', crossing: true },
]
export type Clip = (typeof clips)[number]
export type PeakTime = { label: string; utcMs: number }

export function sequence(
  clip: Clip,
  utcMs: number,
  azimuth: number,
  count: number,
  peaks: PeakTime[],
) {
  const steps = Array.from({ length: count }, (_, i) => i / count)
  if (clip.pan) {
    const key = Math.floor(count / 2)
    return {
      key,
      markers: [],
      positions: steps.map((_, i) => ({
        utcMs,
        azimuth: azimuth + ((i - key) * clip.pan) / count,
      })),
    }
  }
  if (
    clip.crossing &&
    (peaks.length !== 3 || peaks.some((p) => !Number.isFinite(p.utcMs) || p.utcMs <= 0))
  )
    throw Error('Missing measured meteor peaks')
  const times = new Set(steps.map((t) => utcMs + (clip.from + t * (clip.to - clip.from)) * 1000))
  times.add(utcMs)
  for (const peak of peaks) times.add(peak.utcMs)
  const sorted = [...times].sort((a, b) => a - b)
  return {
    key: sorted.indexOf(utcMs),
    markers: peaks.map((p) => ({ label: p.label, index: sorted.indexOf(p.utcMs) })),
    positions: sorted.map((t) => ({ utcMs: t, azimuth })),
  }
}
