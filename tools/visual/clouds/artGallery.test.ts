import { expect, it } from 'vitest'
import { artCandidates, artClips, artTimeline } from './artGallery'
import { gallery } from './gallery'

const utcMs = Date.parse('2024-12-14T08:06:07.991Z')
const view = { azimuth: 165, altitude: 50, fov: 80 }
const peaks = [
  { label: 'Emission peak', utcMs: utcMs + 4.75 },
  { label: 'Clear peak', utcMs: utcMs + 2.5 },
  { label: 'Cloudy peak', utcMs: utcMs - 45.125 },
]

it('keeps camera pans, drift and subframe meteor peaks on one shared clock per comparison', () => {
  for (const clip of artClips) {
    const times = clip.crossing ? peaks : []
    const { poses, markers, durationMs, key } = artTimeline(clip, utcMs, view, times)
    expect(poses[0]!.atMs).toBe(0)
    expect(poses.at(-1)!.atMs).toBeLessThan(durationMs)
    expect(poses.every((f, i) => i === 0 || f.atMs > poses[i - 1]!.atMs)).toBe(true)
    expect(poses[key]!.utcMs).toBe(clip.crossing ? peaks[2]!.utcMs : utcMs)
    expect(markers.map((m) => poses[m.index]!.utcMs)).toEqual(times.map((m) => m.utcMs))
    if (clip.pan) {
      expect(poses.every((p) => p.utcMs === utcMs)).toBe(true)
      expect(poses[key]!.azimuth).toBe(view.azimuth)
    } else {
      expect(poses.every((p) => p.azimuth === view.azimuth)).toBe(true)
    }
  }
})

it('identifies the native reference and accepts only complete pairs for scrubbing', () => {
  const track = artClips.find((c) => c.crossing)!
  const { poses, ...clip } = artTimeline(track, utcMs, view, peaks)
  const frames = poses.map((p, i) => ({
    ...p,
    files: artCandidates.map(([name]) => 'frames/' + i + '-' + name + '.png'),
  }))
  const images = artCandidates.map(([name, label]) => ({
    label,
    file: name + '.png',
    difference: null,
  }))
  const shot = {
    id: track.id,
    name: track.cue,
    notes: '',
    seed: 126,
    utcMs,
    clip: { ...clip, frames },
    images,
  }
  const settings = { width: 1280, height: 800, edition: 'D.1.5' } as const
  const html = gallery([shot], settings)
  expect(html).toContain('Original B · Native')
  expect(html).toContain('Evolved cloudy peak')
  expect(html).toContain('Quarter speed')
  frames[0]!.files.pop()
  expect(() => gallery([shot], settings)).toThrow('Incomplete motion clip')
})
