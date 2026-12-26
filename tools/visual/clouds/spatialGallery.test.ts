import { afterEach, expect, it, vi } from 'vitest'
import { gallery } from './gallery'
import { detailAtKey, viewport } from './reconstructionEvidence'
import { panResidual } from './panResidual'
import {
  clipPlan,
  cropFor,
  spatialClips,
  stillIds,
  stillLooks,
  stillMoments,
  towerCrop,
} from './spatialGallery'
import { control } from './spatial'

afterEach(() => vi.unstubAllGlobals())
const utc = 1_500_000
const view = { azimuth: 175, altitude: 20, fov: 48 }

it('uses the approved control, both CL24 crops, isolated solar treatments and a tighter camera', () => {
  const ids = new Set()
  for (const id of stillIds) {
    const looks = stillLooks(id)
    expect(looks[0]!.choice).toEqual(control)
    expect(new Set(looks.map((l) => l.key)).size).toBe(looks.length)
    for (const shot of stillMoments(id, utc, view)) {
      expect(ids.has(shot.id)).toBe(false)
      ids.add(shot.id)
    }
    for (const trial of looks.filter((t) => ['luminous', 'radiant'].includes(t.key))) {
      expect(id).toBe('CL23')
      expect(trial.choice).toEqual({ ...control, glow: trial.key })
    }
  }
  expect(stillMoments('CL23', utc, view).map((t) => [t.utcMs - utc, t.view.fov])).toEqual([
    [-8000, 48],
    [0, 48],
    [20000, 48],
    [0, 18],
  ])
  expect(towerCrop.y + towerCrop.height).toBeLessThan(cropFor('CL24').y)
  const images = stillLooks('CL24').map((l) => ({
    label: l.label,
    file: l.key + '.png',
    difference: null,
  }))
  const html = gallery([{ id: 'CL24', name: 'Towers', notes: '', seed: 1, utcMs: utc, images }], {
    ...viewport,
    edition: 'C.5.4.4a',
  })
  expect(html).toContain("location.hash.slice(1) || 'CL24'")
  expect(html).toContain('Blue noise 75%')
})

it('compares identical camera poses and exact UTC peaks while distinguishing weather from motion', () => {
  const ids = new Set()
  for (const c of spatialClips) {
    const peaks =
      c.track === 'crossing'
        ? [utc - 0.75, utc + 0.48, utc - 2.77].map((utcMs, i) => ({ utcMs, label: String(i) }))
        : []
    const p = clipPlan(c, utc, view, 12, peaks)
    expect(ids.has(p.id)).toBe(false)
    ids.add(p.id)
    expect(p.timeline[p.key]).toEqual({ ...view, utcMs: utc })
    expect(p.timeline.every((t) => t.utcMs === utc)).toEqual(p.frozen)
    if (peaks.length)
      expect(p.markers.map((m) => p.timeline[m.index]!.utcMs)).toEqual(peaks.map((t) => t.utcMs))
    if (c.track === 'diagonal') expect(p.timeline).toEqual(p.timeline.slice().reverse())
    if (c.track === 'zoom') expect(p.timeline.at(-1)!.fov).toBe(24)
    if (c.track === 'classic') expect(p.timeline[1]!.azimuth - p.timeline[0]!.azimuth).toBe(0.5)
    if (c.track === 'subpixel') expect(p.shots.at(-1)!.key).toBe('dense')
    if (p.id === 'CL24' || p.id === 'CL31') {
      expect(p.shots.map((v) => v.key)).toEqual(
        expect.arrayContaining([
          'control',
          'candidate',
          'blue',
          'blue75',
          'jitter50',
          'jitter75',
          'direction',
          'width384',
          'angular384',
          'linear384',
        ]),
      )
      const stills = stillLooks(c.id)
      for (const trial of p.shots)
        expect(stills.find((v) => v.key === trial.key)?.choice).toEqual(trial.choice)
    }
  }
  expect(() => clipPlan(spatialClips[0]!, utc, view, 9)).toThrow()
})

it('moves approximately the same number of control texels in wide and narrow fields', () => {
  const clip = spatialClips.find((c) => c.track === 'subpixel')!
  for (const pose of [
    { ...view, altitude: 2, fov: 9 },
    { ...view, altitude: 27, fov: 70 },
  ]) {
    const { timeline, texelSteps } = clipPlan(clip, utc, pose, 12)
    const rad = Math.PI / 180
    const focal = 160 / Math.tan(pose.fov * 0.5 * rad)
    expect(new Set(texelSteps)).toEqual(new Set([0.25, 0.5, 1]))
    for (const [i, step] of texelSteps.entries()) {
      const yaw = (timeline[i + 1]!.azimuth - timeline[i]!.azimuth) * rad
      expect(focal * Math.tan(yaw) * Math.cos(pose.altitude * rad)).toBeCloseTo(step, 3)
    }
  }
})

// Synthetic decoded pixels exercise the browser callbacks without running a GPU.
function mockFrames(frames: Record<string, Uint8Array>) {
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
        let path = ''
        return {
          drawImage(img: { src: string }) {
            path = img.src
          },
          getImageData() {
            return { data: frames[path] }
          },
        }
      }
    },
  )
}
it('distinguishes horizontal bands from column noise with the same mean absolute error', async () => {
  const stripes = (a: number[]) => Uint8Array.from(a.flatMap((v) => [v, v, v, 255]))
  mockFrames({
    vertical: stripes([20, 180, 20, 180]),
    horizontal: stripes([20, 20, 180, 180]),
    ref: stripes([100, 100, 100, 100]),
  })
  const compare = (source: string) =>
    detailAtKey({ source, reference: 'ref', crop: { x: 0, y: 0, width: 2, height: 2 }, rows: true })
  expect(await compare('vertical')).toMatchObject({ lumaMAE: 80, rowDelta: 0 })
  expect(await compare('horizontal')).toMatchObject({ lumaMAE: 80, rowDelta: 160 })
})
it('keeps odd-pixel changes and rejects a change of weather time in camera metrics', async () => {
  const original = new Uint8Array(viewport.width * viewport.height * 4),
    next = original.slice()
  const i = (401 * 1280 + 641) * 4
  next.fill(80, i, i + 3)
  mockFrames({ original, next })
  const pose = { utcMs: utc, ...view }
  const args = {
    pairs: [
      ['original', 'original'],
      ['next', 'original'],
    ],
    poses: [pose, pose],
    altitude: 20,
    fov: 48,
    step: 0,
    crop: { x: 640, y: 400, width: 2, height: 2 },
    lossless: true,
  }
  expect((await panResidual(args)).standard.mean).toBeCloseTo(20)
  await expect(
    panResidual({ ...args, poses: [pose, { ...pose, utcMs: utc + 1 }] }),
  ).rejects.toThrow('frozen')
})

it('reprojects tilted, zoomed rays across north before comparing the sky', async () => {
  const poses = [
    { utcMs: utc, azimuth: 357, altitude: 16, fov: 54 },
    { utcMs: utc, azimuth: 3, altitude: 21, fov: 29 },
  ]
  // Independent synthetic sky. RGB encodes the east and up components
  // of each normalized direction. A correct warp leaves quantization error.
  const [start, finish] = poses.map((p) => {
    const bytes = new Uint8Array(1280 * 800 * 4)
    const r = Math.PI / 180
    const sin = Math.sin(p.azimuth * r),
      cos = Math.cos(p.azimuth * r)
    const se = Math.sin(p.altitude * r),
      ce = Math.cos(p.altitude * r)
    const focal = 400 / Math.tan(p.fov * 0.5 * r)
    for (let y = 0; y < 800; y++) {
      const dy = (399.5 - y) / focal
      for (let x = 0; x < 1280; x++) {
        const dx = (x - 639.5) / focal
        const east = dx * cos + (ce - se * dy) * sin
        const up = se + ce * dy
        const value = Math.round(80 + (110 * (east + up)) / Math.sqrt(1 + dx * dx + dy * dy))
        const i = 4 * (y * 1280 + x)
        bytes[i] = bytes[i + 1] = bytes[i + 2] = Math.max(0, Math.min(255, value))
      }
    }
    return bytes
  })
  mockFrames({ start: start!, finish: finish! })
  const args = {
    pairs: [
      ['start', 'start'],
      ['finish', 'finish'],
    ],
    altitude: 0,
    fov: 54,
    step: 0,
    lossless: true,
    crop: { x: 470, y: 230, width: 340, height: 340 },
  }
  expect((await panResidual(args)).standard.mean).toBeGreaterThan(10)
  expect((await panResidual({ ...args, poses })).standard.mean).toBeLessThan(0.5)
})
