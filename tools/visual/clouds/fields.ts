export { weatherMap, billows, mapSize, noiseSize } from '../../../src/simulation/clouds/noise'
export const airWidth = 256
export const airHeight = 64

// Spherical clear-air columns in km. The table is parameterized by local
// light elevation sine and altitude above the study ground. Alpha identifies
// Earth's shadow. It is interpolated over the narrow geometric limb.
export function airColumn(height: number, mu: number) {
  const r = 6371 + height,
    b = r * mu
  if (mu < 0 && b * b >= height * (12742 + height)) return [0, 0, 0, 0] as const
  const length = Math.sqrt(b * b + (100 - height) * (12842 + height)) - b
  let molecules = 0,
    aerosol = 0,
    ozone = 0,
    previous = 0
  for (let i = 1; i <= 80; i++) {
    const end = length * (i / 80) ** 2,
      s = 0.5 * (previous + end),
      ds = end - previous
    const h = Math.max(0, Math.sqrt(r * r + s * (s + 2 * b)) - 6371)
    molecules += ds * Math.exp(-h / 8)
    aerosol += ds * Math.exp(-h / 1.2)
    ozone += ds * Math.max(0, 1 - Math.abs(h - 25) / 15)
    previous = end
  }
  return [molecules, aerosol, ozone, 1] as const
}
export function airColumns() {
  const data = new Float32Array(airWidth * airHeight * 4)
  for (let y = 0; y < airHeight; y++)
    for (let x = 0; x < airWidth; x++) {
      const q = (x / (airWidth - 1)) * 2 - 1
      data.set(airColumn(100 * (y / (airHeight - 1)) ** 2, q * Math.abs(q)), (y * airWidth + x) * 4)
    }
  return data
}
