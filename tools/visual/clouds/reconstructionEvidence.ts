import type { PanCrop } from './panResidual.ts'
import type { Filter, Precision } from './reconstruction.ts'
import { clips, type Clip } from './lightingSequence.ts'

export const viewport = { width: 1280, height: 800 }
export const stillScenes = [
  'CL02',
  'CL03',
  'CL04',
  'CL06',
  'CL07',
  'CL11',
  'CL18',
  'CL22',
  'CL23',
  'CL24',
  'CL25',
  'CL26',
  'CL27',
  'CL29',
  'CL30',
]

// Keep the C.5.1 Daylight crop. CL18 looks across the distant bank above
// the ridge, CL24 below the towers and just above the foreground trees.
export const horizons: Readonly<Partial<Record<string, PanCrop>>> = {
  CL02: { x: 100, y: 500, width: 1080, height: 110 },
  CL18: { x: 100, y: 320, width: 1080, height: 220 },
  CL24: { x: 96, y: 554, width: 1088, height: 94 },
}

export function motionCases(count: number) {
  if (!Number.isInteger(count) || count < 8 || count > 48 || count % 2 !== 0)
    throw Error('Use an even number of frames from 8 to 48')
  const pans: Clip[] = Object.keys(horizons).map((id) => ({
    id,
    from: 0,
    to: 0,
    pan: (id === 'CL02' ? 48 : count) * 0.5,
    cue: 'Frozen sky · 0.5° per frame',
  }))
  return [...pans, ...clips.filter((c) => ['CL28', 'CL27', 'CL22', 'CL06'].includes(c.id))]
}

export interface Variant {
  precision: Precision
  filter: Filter
  format: 'RGBA16F' | 'RGBA8'
  label: string
}
export function variants(floatSupported: boolean): Variant[] {
  const paths: Precision[] = floatSupported ? ['auto', 'byte'] : ['byte']
  const filters: Filter[] = ['encoded', 'linear']
  return paths.flatMap((precision) =>
    filters.map((filter) => {
      const format = precision === 'auto' ? 'RGBA16F' : 'RGBA8'
      return {
        precision,
        filter,
        format,
        label: format + ' · ' + (filter === 'encoded' ? 'Existing' : 'Linear'),
      }
    }),
  )
}

// Runs in the browser. Both inputs are lossless presentation captures.
// Compare adjacent gradients with the denser image of the same treatment.
// Penalize excessive blur and spurious detail, regardless of sign.
export async function detailAtKey({
  source,
  reference,
  crop,
  rows = false,
}: {
  source: string
  reference: string
  crop: PanCrop
  rows?: boolean
}) {
  const { x, y, width, height } = crop
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
  async function decode(src: string) {
    const image = new Image()
    image.src = src
    await image.decode()
    if (image.naturalWidth !== 1280 || image.naturalHeight !== 800)
      throw Error('Expected 1280 × 800 PNG')
    ctx.drawImage(image, -x, -y)
    const { data } = ctx.getImageData(0, 0, width, height)
    const luma = new Float32Array(width * height)
    for (let i = 0; i < luma.length; i++) {
      const k = 4 * i
      luma[i] = 0.2126 * data[k]! + 0.7152 * data[k + 1]! + 0.0722 * data[k + 2]!
    }
    return luma
  }
  const a = await decode(source),
    b = await decode(reference)
  let delta = 0,
    brightness = 0,
    detail = 0,
    refDetail = 0,
    gradientError = 0
  function edge(i: number, j: number) {
    const v = a[i]! - a[j]!,
      w = b[i]! - b[j]!
    gradientError += Math.abs(v - w)
    detail += Math.abs(v)
    refDetail += Math.abs(w)
  }
  for (let i = 0; i < a.length; i++) {
    delta += Math.abs(a[i]! - b[i]!)
    brightness += a[i]! - b[i]!
    if (i % width) edge(i, i - 1)
    if (i >= width) edge(i, i - width)
  }
  const edges = 2 * width * height - width - height
  // Coherent horizontal bands can follow the same sky across a pan.
  // Compare adjacent row means of signed error, so alternating bright
  // and dark stripes count even when their overall mean bias is zero.
  let rowDelta = 0
  if (rows && height > 1) {
    let previous = 0
    for (let y = 0; y < height; y++) {
      let sum = 0
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        sum += a[i]! - b[i]!
      }
      if (y) rowDelta += Math.abs(sum - previous)
      previous = sum
    }
    rowDelta /= width * (height - 1)
  }
  return {
    ...(rows && { rowDelta }),
    lumaMAE: delta / a.length,
    lumaBias: brightness / a.length,
    edgeMAE: gradientError / edges,
    edgeMagnitude: detail / edges,
    referenceEdgeMagnitude: refDetail / edges,
  }
}
