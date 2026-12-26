import { it, expect } from 'vitest'
import { directTracks, directTimeline } from './directGallery'
import { gallery } from './gallery'
import { directCrossing, moonlitKey, compareCrossing } from './measurements'
import { weather } from '../../../src/simulation/clouds/weather'
import { airProfile } from '../../../src/simulation/optics/profile'

it('uses the cloudy peak on a shared timeline without rounding any measured bookmark', () => {
  for (const shot of directTracks) {
    const crossings = shot.id === 'CL22' || shot.id === 'CL06'
    const shift = shot.id === 'CL22' ? -78.15625 : -3.25
    const peaks = [
      { label: 'Emission peak', utcMs: moonlitKey - 0.25 },
      { label: 'Clear peak', utcMs: moonlitKey + 0.5 },
      { label: 'Cloudy peak', utcMs: moonlitKey + 0.5 + shift },
    ]
    for (const quick of [true, false]) {
      const c = directTimeline(shot, moonlitKey, peaks, quick)
      expect(c.poses[c.key]!.utcMs).toBe(crossings ? peaks[2]!.utcMs : moonlitKey)
      expect(c.poses[0]!.atMs).toBe(0)
      expect(c.poses.every((p, i) => i === 0 || p.utcMs > c.poses[i - 1]!.utcMs)).toBe(true)
      if (crossings)
        expect(c.markers.map((m) => c.poses[m.index]!.utcMs)).toEqual(peaks.map((p) => p.utcMs))
    }
  }
})
it('keeps the legacy threshold in the archive and retains dim direct light in D.1', () => {
  const w = weather('overcast', 126, moonlitKey, airProfile(0.2, 180))
  const opaque = {
    ...w,
    high: { ...w.high, family: 'Cirrostratus' as const, depth: 24, coverage: 100 },
  }
  const direct = directCrossing(opaque, 0.2)
  expect(direct.cloudy?.magnitude).toBeGreaterThan(20)
  expect(direct.cloudy?.fraction).toBeLessThan(1e-8)
  expect(compareCrossing(opaque).cloudy).toBeNull()
  expect(directCrossing(opaque, 0.45).clear!.magnitude).toBeGreaterThan(direct.clear!.magnitude)
})
it('offers a synchronized inspection speed and a clear key image', () => {
  const html = gallery(
    [
      {
        id: 'CL22',
        name: 'Opening',
        notes: '',
        seed: 126,
        utcMs: moonlitKey,
        reference: { file: 'clear.png' },
        images: ['direct', 'previous', 'clear'].map((label) => ({
          label,
          file: label + '.png',
          difference: null,
        })),
        clip: {
          fps: 20,
          key: 0,
          frames: [
            { files: ['direct.png', 'previous.png', 'clear.png'], utcMs: moonlitKey, azimuth: 0 },
          ],
        },
      },
    ],
    { width: 1280, height: 800, edition: 'D.1' },
  )
  expect(html).toContain('Clear · Key moment')
  expect(html).toContain('Quarter speed')
  expect(html).toContain("|| 'CL22'")
})
