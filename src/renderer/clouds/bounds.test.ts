import { expect, it } from 'vitest'
import { cloudFrame, generatedFootprint, interval } from '../../simulation/clouds/field'
import { defaultStructure } from '../../simulation/clouds/morphology'
import { mapSize } from '../../simulation/clouds/noise'
import { fieldBytes, map } from '../../simulation/clouds/texture'
import { altitude, weather } from '../../simulation/clouds/weather'
import { bindBounds, broadBounds } from './bounds'

const source = fieldBytes().map
const { levels, slope } = broadBounds(source)

it('bounds every underlying red texel, including odd corners at each mip', () => {
  for (const [mip, { data, width }] of levels.entries()) {
    const block = 2 << mip
    expect(width).toBe(mapSize / block)
    const expected = new Uint8Array(data.length)
    for (let y = 0; y < mapSize; y++)
      for (let x = 0; x < mapSize; x++) {
        const i = Math.floor(x / block) + width * Math.floor(y / block)
        expected[i] = Math.max(expected[i]!, source[4 * (x + mapSize * y)]!)
      }
    expect(data.every((v, i) => v === expected[i])).toBe(true)
  }
  expect(levels.at(-1)!.width).toBe(1)
})

it('includes the warp slope across both wrapped seams', () => {
  const seam = new Uint8Array(source.length)
  // All interior differences are small. The maximum is the G wrap in Y.
  for (let y = 0; y < mapSize; y++) seam.fill(y >> 1, y * mapSize * 4, (y + 1) * mapSize * 4)
  for (let i = 0; i < seam.length; i += 4) seam[i] = 0
  expect(broadBounds(seam).slope).toBe(255 / 256)
})

it('keeps the static maximum texture lazy and releasable', () => {
  const bounds = bindBounds()
  expect(bounds.bytes).toBe(0)
  expect(bounds.uniforms.warpSlope.value).toBeLessThan(0)
  bounds.load()
  const texture = bounds.uniforms.broadMax.value!
  expect(texture.mipmaps.length).toBe(9)
  expect(texture.generateMipmaps).toBe(false)
  expect(bounds.bytes).toBe(87381)
  bounds.load()
  expect(bounds.uniforms.broadMax.value).toBe(texture)
  bounds.release()
  expect(bounds.uniforms.broadMax.value).toBeNull()
  expect(bounds.bytes).toBe(0)
})

// Mirror the four-fetch proof on the CPU. Compare it to a dense sweep of
// the actual, independently evaluated coverage mask within each span.
it.each([undefined, 'revived', 'evolved'] as const)(
  'rejects only empty generated spans under shear, wind, wrapped UVs and grazing rays (%s)',
  (artistic) => {
    const w = weather('fair', 153, 0, { radius: 6371.18 })
    if (artistic) w.artistic = artistic
    const warpFrequency = artistic ? 0.43 / 12 : 0.019
    const mapFrequency = artistic ? 1 / 12 : 0.074
    const amplitude = artistic ? 0.024 : 0.029
    const gain = artistic ? 256 / 255 : 1
    const margin = artistic ? 0.09 : 0.05
    const edge = artistic ? 0.1364 : 0.105
    w.morphology = {
      version: 1,
      generator: 'specialized',
      low: { ...defaultStructure(), shear: 1 },
      high: defaultStructure(),
    }
    let skipped = 0,
      eligible = 0
    for (const utc of [-59000, 0, 3780000]) {
      const low = cloudFrame(w, utc).low
      const { leanX, leanZ } = low.shape!
      const [du, dv] = low.offsets[0]!
      const [u, v] = low.offsets[1]!
      const { base, thickness, scale } = low.layer
      for (let i = 0; i < 192; i++) {
        const up = ((i % 12) / 12) ** 2
        const x = Math.sqrt(1 - up * up) * Math.cos(i * 2.4)
        const z = Math.sqrt(1 - up * up) * Math.sin(i * 2.4)
        const { start, end } = interval(low, up)
        const level = (s: number) => (altitude(low.radius, up, s) - base) / thickness
        for (let j = 0; j < 18; j++) {
          const width = (end - start) / 18,
            mid = start + (j + 0.5) * width
          const lo = level(mid - 0.5 * width),
            hi = level(mid + 0.5 * width)
          const center = (dir: number, lean: number) =>
            (dir * mid) / scale + (0.5 * (hi + lo) - 0.14) * lean
          const extent = (dir: number, lean: number) =>
            (0.5 * width * Math.abs(dir) + 0.002) / scale + 0.5 * (hi - lo) * Math.abs(lean)
          const a = center(x, leanX),
            b = center(z, leanZ),
            rx = extent(x, leanX),
            rz = extent(z, leanZ)
          const warp = Math.min(1, slope * gain * mapSize * warpFrequency * (rx + rz) + 0.0001)
          function range(p: number, r: number, offset: number, channel: number) {
            const shift = map(warpFrequency * a + du, warpFrequency * b + dv, channel) * gain - 0.5
            const c = mapSize * (mapFrequency * p + offset + amplitude * shift) - 0.5
            const delta = mapSize * (mapFrequency * r + amplitude * warp) + 0.05
            return [Math.floor(c - delta), Math.floor(c + delta) + 1] as const
          }
          const [x0, x1] = range(a, rx, u, 0),
            [z0, z1] = range(b, rz, v, 1)
          const mip = Math.floor(Math.log2(Math.max(x1 - x0, z1 - z0) + 0.25))
          const block = levels[mip]
          if (!block) continue
          eligible++
          const cell = (p: number) => (p & (mapSize - 1)) >> (mip + 1)
          const texel = (x: number, z: number) => block.data[cell(x) + block.width * cell(z)]! / 255
          if (
            Math.max(texel(x0, z0), texel(x0, z1), texel(x1, z0), texel(x1, z1)) + margin >=
            1 - w.low.coverage / 100 - edge
          )
            continue
          skipped++
          for (let k = 0; k <= 32; k++) {
            const s = mid + (k / 32 - 0.5) * width,
              t = (level(s) - 0.14) * scale
            const point = generatedFootprint(low, s * x + leanX * t, s * z + leanZ * t)
            if (point.mask > 0) throw Error('Skipped an occupied point')
          }
        }
      }
    }
    expect(skipped).toBeGreaterThan(0.05 * eligible)
  },
)
