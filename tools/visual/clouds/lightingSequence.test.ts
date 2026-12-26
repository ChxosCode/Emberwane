import { expect, it } from 'vitest'
import { clips, sequence, stillViews } from './lightingSequence'
import { gallery } from './gallery'

const key = Date.UTC(2024, 11, 14, 8, 6, 7, 991)
const clip = clips.find((c) => c.id === 'CL22' && c.crossing)!
const peaks = [
  { label: 'Emission peak', utcMs: key },
  { label: 'Clear peak', utcMs: key + 0.0625 },
  { label: 'Cloudy peak', utcMs: key - 78.15625 },
]

it('preserves fractional peaks even when a marker coincides with a frame', () => {
  const { positions, markers, key: index } = sequence(clip, key, 257, 24, peaks)
  const times = positions.map((p) => p.utcMs)
  expect(times).toHaveLength(26)
  expect(times[index]).toBe(key)
  expect(times).toEqual([...new Set(times)].sort((a, b) => a - b))
  expect(markers.map((m) => times[m.index])).toEqual(peaks.map((p) => p.utcMs))
  expect(() => sequence(clip, key, 257, 24, peaks.slice(0, 2))).toThrow('Missing measured')
})

it('keeps weather fixed on the pan and includes the scene key in every sequence', () => {
  for (const c of clips) {
    const { positions, key: index } = sequence(c, key, 80, 12, c.crossing ? peaks : [])
    expect(positions[index]).toEqual({ utcMs: key, azimuth: 80 })
    expect(new Set(positions.map((p) => p.utcMs)).size === 1).toBe(!!c.pan)
    expect(new Set(positions.map((p) => p.azimuth)).size === 1).toBe(!c.pan)
  }
})

it('provides a shared atmosphere for all four lights and three atmospheres for Hybrid', () => {
  expect(new Set(stillViews.filter((v) => v.air === 'transport').map((v) => v.light)).size).toBe(4)
  expect(new Set(stillViews.filter((v) => v.light === 'hybrid').map((v) => v.air)).size).toBe(3)
})

it('links peak controls only in the lighting gallery and rejects markers outside the clip', () => {
  const files = ['frames/left.jpg', 'frames/right.jpg']
  const shot = {
    id: 'CL22',
    name: 'Passing window',
    seed: 126,
    utcMs: key,
    notes: '',
    images: files.map((file) => ({ file, label: file, difference: null })),
    clip: {
      fps: 12,
      key: 0,
      frames: [{ utcMs: key, azimuth: 257, files }],
      markers: [{ index: 0, label: 'Clear peak' }],
    },
  }
  const screen = { width: 1280, height: 800 }
  const study = { ...screen, edition: 'C.5.3' as const }
  expect(gallery([shot], screen)).not.toContain('id="markers"')
  expect(gallery([shot], study)).toContain('id="markers"')
  shot.clip.markers[0]!.index = 1
  expect(() => gallery([shot], study)).toThrow('Missing motion marker')
})
