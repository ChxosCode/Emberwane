import { billows, weatherMap, noiseSize, mapSize } from './noise.ts'

// The GPU uploads these same bytes in units of 1/256. All three axes
// repeat and samples at the centers of texels are exact on the CPU.
let data: { map: Uint8Array; volume: Uint8Array } | undefined
export function fieldBytes() {
  return (data ??= { map: weatherMap(), volume: billows() })
}
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export function smooth(lo: number, hi: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}
export function map(u: number, v: number, c: number) {
  const bytes = fieldBytes().map,
    n = mapSize
  const a = u * n - 0.5,
    b = v * n - 0.5,
    x = Math.floor(a),
    y = Math.floor(b)
  const i = (x & (n - 1)) * 4 + c,
    j = ((x + 1) & (n - 1)) * 4 + c
  const y0 = (y & (n - 1)) * n * 4,
    y1 = ((y + 1) & (n - 1)) * n * 4
  return (
    mix(
      mix(bytes[y0 + i]!, bytes[y0 + j]!, a - x),
      mix(bytes[y1 + i]!, bytes[y1 + j]!, a - x),
      b - y,
    ) / 256
  )
}
export function volume(u: number, v: number, w: number) {
  const bytes = fieldBytes().volume,
    n = noiseSize
  const a = u * n - 0.5,
    b = v * n - 0.5,
    c = w * n - 0.5,
    x = Math.floor(a),
    y = Math.floor(b),
    z = Math.floor(c)
  const i = x & (n - 1),
    j = (x + 1) & (n - 1),
    y0 = (y & (n - 1)) * n,
    y1 = ((y + 1) & (n - 1)) * n
  const row = (k: number) =>
    mix(
      mix(bytes[k + y0 + i]!, bytes[k + y0 + j]!, a - x),
      mix(bytes[k + y1 + i]!, bytes[k + y1 + j]!, a - x),
      b - y,
    )
  return mix(row((z & (n - 1)) * n * n), row(((z + 1) & (n - 1)) * n * n), c - z) / 256
}

export type UVW = [number, number, number]
export const fract = (x: number) => x - Math.floor(x)
export function salt(seed: number, key: number) {
  let h = Math.imul((seed | 0) ^ key, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}
