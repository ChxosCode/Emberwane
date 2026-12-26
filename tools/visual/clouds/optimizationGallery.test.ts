import { afterEach, expect, it, vi } from 'vitest'
import { gallery } from './gallery'
import {
  clipPlan,
  imageStats,
  marks,
  stillIds,
  stillLooks,
  studyClips,
} from './optimizationGallery'
import { control } from './optimization'

const view = { azimuth: 90, altitude: 30, fov: 90 }
const utc = 80_000
afterEach(() => vi.unstubAllGlobals())

it('keeps each single-axis still on the C.5.4.2 control and names the offline study', () => {
  for (const id of stillIds) {
    const looks = stillLooks(id)
    expect(new Set(looks.map((l) => l.key)).size).toBe(looks.length)
    expect(looks[0]!.choice).toEqual(control)
    for (const look of looks.slice(2)) {
      const changes = Object.entries(look.choice).filter(
        ([k, value]) => value !== control[k as keyof typeof control],
      )
      expect(changes).toHaveLength(look.clear || look.background ? 0 : 1)
    }
  }
  const images = stillLooks('CL23').map((l) => ({
    label: l.label,
    file: l.key + '.png',
    difference: null,
  }))
  const html = gallery([{ id: 'CL23', name: 'Sun', images, seed: 1, utcMs: utc, notes: '' }], {
    edition: 'C.5.4.3',
    width: 1280,
    height: 800,
  })
  expect(html).toContain('C.5.4.3')
  expect(html).toContain('contrast air')
})

it('keeps alignment, precise bookmarks, wind and zoom separate at all gallery rates', () => {
  for (const count of [8, 12, 48]) {
    const clips = studyClips(count)
    const ids = new Set<string>()
    for (const c of clips) {
      const peaks = c.crossing
        ? [0, 1, 1.125].map((t) => ({ label: String(t), utcMs: utc + t }))
        : marks(c.id, utc)
      const plan = clipPlan(c, utc, view, count, peaks)
      ids.add(plan.id)
      expect(plan.timeline[plan.key]).toEqual({ utcMs: utc, azimuth: 90, fov: 90 })
      expect(plan.markers.map((m) => plan.timeline[m.index]!.utcMs)).toEqual(
        peaks.map((m) => m.utcMs),
      )
      if (c.pan) {
        expect(
          plan.timeline.every(
            (p, i) => p.utcMs === utc && p.fov === 90 && p.azimuth === 90 + (i - plan.key) * 0.5,
          ),
        ).toBe(true)
        expect(plan.views[1]!.choice).toEqual({ ...control, placement: 'midpoint' })
      }
      if (c.zoom) expect(plan.timeline[0]!.fov).toBeGreaterThan(plan.timeline.at(-1)!.fov)
      if (c.wind) expect(plan.timeline[0]!.utcMs).toBeLessThan(plan.timeline.at(-1)!.utcMs)
    }
    expect(ids.size).toBe(clips.length)
  }
})

it('separates a known disk, its near-white surroundings and remote white pixels', async () => {
  const data = new Uint8ClampedArray(1280 * 640 * 4)
  for (const [x, code] of [
    [640, 255],
    [650, 251],
    [710, 255],
  ] as const) {
    const index = 4 * (400 * 1280 + x)
    data.fill(code, index, index + 3)
  }
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 1280
      naturalHeight = 800
      decode() {
        return Promise.resolve()
      }
    },
  )
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        return {
          drawImage() {},
          getImageData() {
            return { data }
          },
        }
      }
    },
  )
  const stats = await imageStats({ url: 'fake', view, source: [Math.sqrt(3) / 2, 0.5, 0, 0.005] })
  expect(stats.total).toMatchObject({ pixels: 819200, white: 2, nearWhite: 3 })
  expect(stats.disk).toMatchObject({ white: 1, nearWhite: 1 })
  expect(stats.outside).toMatchObject({ white: 1, nearWhite: 2 })
  expect(stats.halo).toMatchObject({ white: 0, nearWhite: 1 })
})
