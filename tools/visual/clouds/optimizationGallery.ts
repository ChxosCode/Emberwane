import type { OptimizationChoice } from '../../../src/renderer/clouds/optimization.ts'
import type { View } from '../../../src/observer/view.ts'
import { candidate, control } from './optimization.ts'
import { horizons, motionCases, stillScenes } from './reconstructionEvidence.ts'
import { sequence, type Clip, type PeakTime } from './lightingSequence.ts'
import type { PanCrop } from './panResidual.ts'

export interface Look {
  key: string
  label: string
  choice: OptimizationChoice
  background?: boolean
  clear?: boolean
  dense?: boolean
}

const baseline: Look = { key: 'control', label: 'Control', choice: control }
export const denseReference: Look = {
  ...baseline,
  key: 'dense',
  label: 'Dense reference',
  dense: true,
}
const proposed: Look = { key: 'candidate', label: 'Candidate', choice: candidate }
const trial = (key: string, label: string, change: Partial<OptimizationChoice>): Look => ({
  key,
  label,
  choice: { ...control, ...change },
})
const placement = [baseline, trial('midpoint', 'Midpoint', { placement: 'midpoint' })]
const lights = [
  trial('optimized', 'Optimized', { light: 'optimized' }),
  trial('adaptive', 'Adaptive light', { light: 'adaptive' }),
  trial('hybrid', 'Hybrid', { light: 'hybrid' }),
  trial('refined', 'Refined hybrid', { light: 'refined' }),
]
const atmospheres = [
  trial('shared', 'Shared air', { air: 'shared' }),
  trial('incremental', 'Incremental air', { air: 'incremental' }),
  trial('contrast', 'Contrast air', { air: 'contrast' }),
  trial('distance', 'Distance air', { air: 'distance' }),
]
const highlights = [
  trial('shoulder', 'Shoulder', { highlight: 'shoulder' }),
  trial('source', 'Source', { highlight: 'source' }),
  { ...baseline, key: 'background', label: 'Captured sky', background: true },
  { ...baseline, key: 'clear', label: 'Clear bypass', clear: true },
]

export const stillIds = [...stillScenes, 'CL08', 'CL31', 'CL32', 'CL33'].sort()

export function stillLooks(id: string): Look[] {
  const looks = [baseline, proposed]
  if (['CL02', 'CL03', 'CL04', 'CL06', 'CL11', 'CL23', 'CL24', 'CL25', 'CL30'].includes(id))
    looks.push(...lights)
  if (['CL02', 'CL03', 'CL04', 'CL06', 'CL11', 'CL22', 'CL23', 'CL26', 'CL27', 'CL29'].includes(id))
    looks.push(...atmospheres)
  if (['CL23', 'CL27'].includes(id)) looks.push(...highlights)
  if (panCrops[id]) looks.push(placement[1]!)
  return looks
}

export const panCrops: Readonly<Partial<Record<string, PanCrop>>> = {
  ...horizons,
  CL31: { x: 96, y: 80, width: 1088, height: 310 },
  CL32: { x: 96, y: 106, width: 1088, height: 460 },
}

// Only the pans use the alignment metric. Keep UTC fixed for zoom as well.
// The actual source crossings include their endpoints even at low frame counts.
export type StudyClip = Clip & {
  zoom?: boolean
  wind?: boolean
}
export function studyClips(count: number): StudyClip[] {
  return [
    ...motionCases(count).filter((c) => c.pan || c.crossing || c.id === 'CL28'),
    ...['CL31', 'CL32'].map((id) => ({
      id,
      from: 0,
      to: 0,
      pan: count * 0.5,
      cue: 'Frozen sky · 0.5° per frame',
    })),
    { id: 'CL23', from: -8, to: 20, pan: 0, cue: 'Sun behind a moving cloud' },
    { id: 'CL27', from: -8, to: 10, pan: 0, cue: 'Moon behind a moving cloud' },
    { id: 'CL24', from: 0, to: 0, pan: 0, cue: 'Frozen sky · zoom in', zoom: true },
    { id: 'CL32', from: -8, to: 12, pan: 0, cue: 'Wind and evolution', wind: true },
  ]
}

export function marks(id: string, keyUtc: number): PeakTime[] {
  const offsets = id === 'CL23' ? [0, 8, 28] : id === 'CL27' ? [0, 8, 13, 18] : []
  return offsets.map((seconds, i) => ({
    label: ['Open', 'Edge', 'Covered', 'Reopened'][i] + ' · ' + seconds + ' s',
    utcMs: keyUtc + (seconds - 8) * 1000,
  }))
}

export function clipPlan(c: StudyClip, utc: number, view: View, count: number, peaks: PeakTime[]) {
  const n = c.id === 'CL02' ? 48 : count
  const { key, positions, markers } = sequence(c, utc, view.azimuth, n, peaks)
  const timeline = c.zoom
    ? Array.from({ length: n }, (_, i) => ({
        utcMs: utc,
        azimuth: view.azimuth,
        fov: view.fov * (1 + 0.6 * (0.5 - i / n)),
      }))
    : positions.map((p) => ({ ...p, fov: view.fov }))
  const views = c.pan || c.zoom || c.wind ? placement : [baseline, proposed]
  return {
    id: c.id + (c.zoom ? 'Z' : c.wind ? 'W' : ''),
    key: c.zoom ? n / 2 : key,
    markers,
    timeline,
    views,
    fps: c.pan ? 24 : n / 2,
  }
}

// Runs in Chromium. Count presentation codes on the actual PNG, including
// the Sun or Moon for continuity with C.5.4.1, then separate its disk from
// the surrounding air and cloud. Direction uses the renderer's E/U/S axes.
export async function imageStats({
  url,
  view,
  source,
}: {
  url: string
  view: View
  source: [number, number, number, number] | null
}) {
  const img = new Image()
  img.src = url
  await img.decode()
  if (img.naturalWidth !== 1280 || img.naturalHeight !== 800) throw Error('Unexpected image size')
  const ctx = new OffscreenCanvas(1280, 640).getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, 1280, 640).data
  const rad = Math.PI / 180
  const a = view.azimuth * rad,
    e = view.altitude * rad,
    focus = 400 / Math.tan((view.fov * rad) / 2)
  const [east, up, south, radius] = source ?? [0, 0, 0, 0]
  const north = east * Math.sin(a) - south * Math.cos(a)
  const right = east * Math.cos(a) + south * Math.sin(a)
  const center = north * Math.cos(e) + up * Math.sin(e),
    high = up * Math.cos(e) - north * Math.sin(e)
  const diskLimit = Math.cos(radius),
    haloLimit = Math.cos(3 * rad)
  const measure = () => ({ pixels: 0, white: 0, nearWhite: 0, meanLuma: 0 })
  const total = measure(),
    disk = measure(),
    outside = measure(),
    halo = measure()
  function include(group: typeof total, luma: number, minimum: number) {
    group.pixels++
    group.white += Number(minimum === 255)
    group.nearWhite += Number(minimum >= 250)
    group.meanLuma += luma
  }
  for (let y = 0; y < 640; y++) {
    const v = (399.5 - y) / focus
    for (let x = 0; x < 1280; x++) {
      const i = 4 * (y * 1280 + x),
        r = data[i]!,
        g = data[i + 1]!,
        b = data[i + 2]!
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const minimum = Math.min(r, g, b)
      include(total, l, minimum)
      if (source) {
        const u = (x - 639.5) / focus
        const cosine = (center + u * right + v * high) / Math.sqrt(1 + u * u + v * v)
        if (cosine >= diskLimit) include(disk, l, minimum)
        else {
          include(outside, l, minimum)
          if (cosine >= haloLimit) include(halo, l, minimum)
        }
      }
    }
  }
  for (const group of [total, halo, disk, outside]) if (group.pixels) group.meanLuma /= group.pixels
  if (source && (!disk.pixels || !halo.pixels || radius <= 0))
    throw Error('Expected source in view')
  return { total, ...(source ? { disk, outside, halo } : {}) }
}
