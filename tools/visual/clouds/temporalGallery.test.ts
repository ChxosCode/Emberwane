import { afterEach, expect, it, vi } from 'vitest'
import { gallery } from './gallery'
import { panResidual } from './panResidual'
import { selectProfiles, selectTracks, temporalClips, temporalPlan } from './temporalGallery'

const utc = 1_700_000_000_000
const view = { azimuth: 123, altitude: 23, fov: 56 }
const peaks = [0.125, 0.48, -77.67625].map((offset, i) => ({
  label: String(i),
  utcMs: utc + offset,
}))
afterEach(() => vi.unstubAllGlobals())

it('keeps each camera track frozen and inserts exact stress moments in advancing order', () => {
  const ids = new Set()
  for (const c of temporalClips) {
    const p = temporalPlan(c, utc, view, 10, c.track === 'crossing' ? peaks : [])
    expect(ids.has(p.id)).toBe(false)
    ids.add(p.id)
    expect(p.profiles[0]).toBe('linear')
    expect(p.timeline[p.key]!.utcMs).toBe(utc)
    expect(p.timeline.every((t) => t.utcMs === utc)).toBe(p.frozen)
    if (!p.frozen) {
      for (const [j, t] of p.timeline.slice(1).entries()) {
        const dt = t.utcMs - p.timeline[j]!.utcMs
        expect(dt).toBeGreaterThan(0)
        expect(dt).toBeLessThan(34)
      }
    }
    if (c.track === 'crossing')
      expect(p.markers.map((m) => p.timeline[m.index]!.utcMs)).toEqual(peaks.map((t) => t.utcMs))
    if (c.track === 'diagonal') expect(p.timeline).toEqual(p.timeline.slice().reverse())
    if (c.track === 'zoom') {
      expect(p.timeline[p.key]!.fov).toBe(view.fov)
      expect(p.timeline.at(-1)!.fov / p.timeline.at(-2)!.fov).toBeLessThan(0.8)
    }
    if (c.track === 'pan') {
      expect(p.timeline[p.key]).toEqual({ ...view, utcMs: utc })
      expect(p.denseSequence).toBe(true)
    }
  }
})
it('keeps paired profiles and clips explicit for focused pilot runs', () => {
  const shots = selectTracks('pan')
  expect(shots.map((c) => c.id)).toEqual(['CL24', 'CL31', 'CL18'])
  const profiles = selectProfiles('linear,camera')!
  expect(temporalPlan(shots[0]!, utc, view, 6, [], profiles).profiles).toEqual(['linear', 'camera'])
  expect(() => selectTracks('pan,pan')).toThrow()
  expect(() => selectProfiles('camera,sequence')).toThrow()
  expect(() => selectProfiles('linear,dense')).toThrow()
  expect(() => temporalPlan(shots[0]!, utc, view, 9, [])).toThrow()
  expect(() => temporalPlan(selectTracks('crossing')[0]!, utc, view, 6, [])).toThrow()
})
it('removes aligned motion also visible in the matched dense sequence', async () => {
  const pose = { ...view, utcMs: utc }
  const levels: Record<string, number> = { a: 100, b: 130, c: 150, d: 198 }
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 1280
      naturalHeight = 800
      async decode() {}
    },
  )
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        let selected = ''
        return {
          drawImage(image: { src: string }) {
            selected = image.src
          },
          getImageData() {
            return { data: new Uint8Array(1280 * 800 * 4).fill(levels[selected]!) }
          },
        }
      }
    },
  )
  const args = {
    pairs: [
      ['a', 'c'],
      ['b', 'd'],
    ],
    poses: [pose, pose],
    altitude: view.altitude,
    fov: view.fov,
    step: 0,
    crop: { x: 510, y: 200, width: 8, height: 8 },
    lossless: true,
  }
  const result = await panResidual({ ...args, reference: ['a', 'b'] })
  expect(result.standard.mean).toBeCloseTo(0)
  expect(result.reference.mean).toBeCloseTo(18)
  await expect(panResidual({ ...args, reference: ['a'] })).rejects.toThrow(/dense reference/)
})
it('labels the gallery as an ordered comparison with one reference and per-frame status', () => {
  const files = ['linear.png', 'camera.png']
  const images = files.map((file) => ({ file, label: file, difference: null }))
  const shot = {
    id: 'CL24',
    seed: 0,
    name: 'Pan',
    utcMs: utc,
    notes: '',
    images,
    reference: { file: 'key.png' },
    clip: {
      fps: 10,
      key: 0,
      frames: [
        { ...view, utcMs: utc, files, used: [false, false], status: ['independent', 'fresh'] },
      ],
    },
  }
  const html = gallery([shot], { width: 1280, height: 800, edition: 'C.5.4.4b' })
  expect(html).toContain('History eligibility')
  expect(html).toContain('Dense key frame')
  expect(html).toContain("location.hash.slice(1) || 'CL24'")
  expect(html).not.toContain('Angular, 384 px')
})
