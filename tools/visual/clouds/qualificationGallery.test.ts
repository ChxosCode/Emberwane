import { it, expect } from 'vitest'
import { finalists, framePrefix, tracks, visualTimeline } from './qualificationGallery'
import { gallery } from './gallery'

const shot = { azimuth: 95, altitude: 2, fov: 9 }
const at = Date.parse('2024-12-14T08:06:07.991Z')
const marks = [
  { label: 'Emission peak', utcMs: at - 0.25 },
  { label: 'Clear peak', utcMs: at + 0.5 },
  { label: 'Cloudy peak', utcMs: at + 0.5 - 78.15625 },
]

it('keeps irregular scientific bookmarks at their actual times', () => {
  for (const quick of [false, true]) {
    const clip = visualTimeline('CL22', at, shot, quick, marks)
    expect(clip.positions).toHaveLength(quick ? 23 : 83)
    expect(clip.positions[clip.key]!.utcMs).toBe(at)
    expect(clip.durationMs).toBe(quick ? 1000 : 2000)
    for (const marker of clip.markers) {
      const position = clip.positions[marker.index]!
      expect(position.utcMs).toBe(marks.find((p) => p.label === marker.label)!.utcMs)
      expect(position.atMs).toBe(clip.durationMs / 2 + position.utcMs - at)
    }
  }
  expect(() => visualTimeline('CL22', at, shot, true, [])).toThrow()
  expect(() => visualTimeline('CL06', at, shot, true, marks)).toThrow()
})

it('labels accelerated sky sequences and preserves the original camera at each bookmark', () => {
  for (const { id } of tracks) {
    if (id === 'CL06' || id === 'CL22') continue
    for (const quick of [false, true]) {
      const { rate, key, positions, durationMs } = visualTimeline(id, at, shot, quick, [])
      expect(positions[key]).toMatchObject({ ...shot, utcMs: at })
      expect(positions).toHaveLength(quick ? 20 : 80)
      if (id === 'CL28') expect(durationMs * rate).toBe(1800000)
      else if (id === 'CL03') expect(durationMs * rate).toBe(20000)
      else expect(rate).toBe(1)
      if (id === 'CL31') expect(positions[0]!.fov).toBeGreaterThan(positions.at(-1)!.fov)
      if (id === 'CL24') expect(positions[0]!.azimuth).toBeLessThan(positions.at(-1)!.azimuth)
    }
  }
})

it('keeps playback controls and the Detail key frame in the qualification gallery only', () => {
  const { positions, ...meta } = visualTimeline('CL22', at, shot, true, marks)
  const frames = positions.map((v, i) => ({
    ...v,
    files: finalists.map((a) => framePrefix('CL22', i) + '-' + a.key + '.png'),
  }))
  const entry = {
    id: 'CL22',
    seed: 126,
    name: 'Moonlight',
    utcMs: at,
    notes: '',
    clip: { ...meta, frames },
    images: finalists.map((v, i) => ({
      file: frames[meta.key]!.files[i]!,
      label: v.label,
      difference: null,
    })),
    reference: { file: 'CL22-detail.png' },
  }
  const view = { width: 1280, height: 800 }
  const html = gallery([entry], { ...view, edition: 'C.5.5' })
  expect(html).toContain('Quarter speed')
  expect(html).toContain('Detail 512')
  expect(gallery([entry], { ...view, edition: 'C.5.4.5' })).not.toContain('id="speed"')
})
