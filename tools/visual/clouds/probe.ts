import { DataUtils, HalfFloatType, type WebGLRenderer, type PerspectiveCamera } from 'three'
import { airProfile } from '../../../src/simulation/optics/profile'
import { createAirTables, viewHeight, viewWidth } from '../../../src/renderer/clearSky'

// Read the linear LUT for benchmarks only. The application never reads
// back pixels to make a measurement or a sighting decision.
interface Sample {
  sun: number
  altitude: number
  azimuth: number
}
declare global {
  interface Window {
    sampleAtmosphere?: (points: Sample[]) => {
      values: number[][]
      stats: Record<string, number>
      float: boolean
    }
  }
}
export function installProbe(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  window.sampleAtmosphere = (points) => {
    const tables = createAirTables(renderer, camera)
    const floating = tables.solar.texture.type === HalfFloatType
    const pixels = floating
      ? new Uint16Array(viewWidth * viewHeight * 4)
      : new Uint8Array(viewWidth * viewHeight * 4)
    const air = airProfile(0.2, 0)
    try {
      let prior = NaN
      const values = points.map(({ sun, altitude, azimuth }) => {
        tables.prepare(air, Math.sin((sun * Math.PI) / 180), -1)
        if (prior !== sun) {
          renderer.readRenderTargetPixels(tables.solar, 0, 0, viewWidth, viewHeight, pixels)
          prior = sun
        }
        const x = Math.sqrt(azimuth / 180) * (viewWidth - 1),
          y = Math.sqrt(Math.sin((altitude * Math.PI) / 180)) * (viewHeight - 1)
        const u = Math.floor(x),
          v = Math.floor(y)
        return [0, 1, 2].map((c) => {
          function read(i: number, j: number) {
            const a =
              pixels[
                4 * (Math.min(viewHeight - 1, j) * viewWidth + Math.min(i, viewWidth - 1)) + c
              ]!
            return floating ? DataUtils.fromHalfFloat(a) : a / 255
          }
          function row(j: number) {
            return read(u, j) * (1 - x + u) + read(u + 1, j) * (x - u)
          }
          return 4 * (row(v) * (1 - y + v) + row(v + 1) * (y - v)) ** 4
        })
      })
      return { values, stats: { ...tables.stats }, float: floating }
    } finally {
      tables.dispose()
    }
  }
  return () => {
    delete window.sampleAtmosphere
  }
}
