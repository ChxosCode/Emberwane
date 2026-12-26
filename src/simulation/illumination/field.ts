import { DEG, wrapDegrees, type Horizontal } from '../../astronomy/frames'
import { dot, subtract } from '../../astronomy/vector'
import { atmosphere, emitter, scatter, sightLine } from './scattering'
import type { FlashField, FlashSettings, FlashSource } from './types'

const width = 144
const height = 73
const intervals = 20
const angles = Float64Array.from({ length: intervals + 1 }, (_, i) => {
  const t = i / intervals
  return Math.cos(Math.PI * t * (0.25 + 0.75 * t))
})

// A branch is already weighted by its population and exposure. Only the
// rendering grid consolidates nearby samples. Keep the integrated color
// and centroid of each cluster independent of clipping and display gain.
export function clusters(sources: readonly FlashSource[]): FlashSource[] {
  const groups: {
    anchor: FlashSource['enu']
    radius2: number
    flux: number
    x: number
    y: number
    z: number
    r: number
    g: number
    b: number
  }[] = []
  for (const s of sources) {
    const light = s.lux100
    if (!light) continue
    let g = groups.find((candidate) => {
      const delta = subtract(candidate.anchor, s.enu)
      return dot(delta, delta) <= candidate.radius2
    })
    if (!g) {
      g = {
        anchor: s.enu,
        radius2: Math.min(16, 0.03 ** 2 * dot(s.enu, s.enu)),
        flux: 0,
        x: 0,
        y: 0,
        z: 0,
        r: 0,
        g: 0,
        b: 0,
      }
      groups.push(g)
    }
    g.flux += light
    g.x += light * s.enu.x
    g.y += light * s.enu.y
    g.z += light * s.enu.z
    g.r += light * s.color[0]
    g.g += light * s.color[1]
    g.b += light * s.color[2]
  }
  return groups.map(({ x, y, z, r, g, b, flux }) => ({
    lux100: flux,
    enu: { x: x / flux, y: y / flux, z: z / flux },
    color: [r / flux, g / flux, b / flux],
  }))
}

function prepare(settings: FlashSettings, k: number, site: number) {
  const m = atmosphere(settings, k, site)
  const rows = Array.from({ length: height }, (_, y) => {
    const alt = 90 * (y / (height - 1)) ** 2
    return { path: sightLine(m, alt), up: Math.sin(alt * DEG), horizontal: Math.cos(alt * DEG) }
  })
  return { m, rows, k, site, settings }
}

/** Preserve the single-flight study API and its numerical reference. */
export function createFlashField() {
  const build = createEventField()
  return (
    sources: readonly FlashSource[],
    settings: FlashSettings,
    extinction: number,
    elevationM: number,
  ) => build([sources], settings, extinction, elevationM)
}

/** The returned field borrows a reusable buffer until the next call.
 * One row is symmetric around each source's bearing. Evaluate only half
 * the distribution, with finer azimuth knots near forward scattering. */
export function createEventField() {
  let cache: ReturnType<typeof prepare> | undefined
  const data = new Float32Array(4 * width * height)
  const values = new Float64Array(intervals + 3)
  const positions = new Float64Array(width)
  return (
    events: readonly (readonly FlashSource[])[],
    settings: FlashSettings,
    extinction: number,
    elevationM: number,
  ): FlashField | null => {
    if (!events.length || !extinction || settings.mode === 'off') return null
    // Cluster only within one physical history. Even nearly coincident
    // meteors must contribute the same color and position as in isolation.
    const grouped = events.flatMap(clusters)
    if (!grouped.length) return null
    if (
      !cache ||
      cache.k !== extinction ||
      cache.site !== elevationM ||
      cache.settings.aerosolShare !== settings.aerosolShare ||
      cache.settings.directionality !== settings.directionality ||
      cache.settings.scaleHeightKm !== settings.scaleHeightKm
    ) {
      cache = prepare(settings, extinction, elevationM)
    }
    const { m, rows } = cache
    data.fill(0)
    for (const s of grouped) {
      const source = emitter(m, s)
      const horizontal = Math.hypot(s.enu.x, s.enu.y)
      const bearing = Math.atan2(s.enu.x, s.enu.y) / Math.PI
      // Inverse of the quadratic knot spacing in angles.
      for (let i = 0; i < width; i++) {
        const d = Math.abs((((2 * i) / width - bearing + 3) % 2) - 1)
        positions[i] = ((Math.sqrt(0.0625 + 3 * d) - 0.25) * intervals) / 1.5
      }
      let offset = 0
      for (const row of rows) {
        const xy = horizontal * row.horizontal,
          z = s.enu.z * row.up
        for (let j = 0; j <= intervals; j++) {
          values[j + 1] = scatter(m, source, row.path, xy * angles[j]! + z)
        }
        values[0] = values[2]!
        values[intervals + 2] = values[intervals]!
        for (const x of positions) {
          const j = Math.min(intervals - 1, Math.floor(x))
          const a = values[j]!,
            b = values[j + 1]!,
            c = values[j + 2]!,
            d = values[j + 3]!
          const t = x - j
          const v = Math.max(
            0,
            b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))),
          )
          data[offset] = data[offset]! + v * s.color[0]
          data[offset + 1] = data[offset + 1]! + v * s.color[1]
          data[offset + 2] = data[offset + 2]! + v * s.color[2]
          data[offset + 3] = data[offset + 3]! + v
          offset += 4
        }
      }
    }
    return { width, height, rgba: data, gain: settings.mode === 'inspect' ? settings.gain : 1 }
  }
}

/** Bilinear luminance, with the same north seam and centers as WebGL. */
export function fieldAt(field: FlashField, direction: Horizontal) {
  return fieldChannel(field, direction, 3)
}

export function fieldChannel(
  field: FlashField,
  { azimuthDeg, altitudeDeg }: Horizontal,
  channel: number,
) {
  if (altitudeDeg < 0) return 0
  const { width: w, height: h, rgba } = field
  const x = (wrapDegrees(azimuthDeg) * w) / 360
  const y = Math.sqrt(Math.min(1, altitudeDeg / 90)) * (h - 1)
  const left = Math.floor(x),
    right = (left + 1) % w
  const low = Math.floor(y),
    high = Math.min(low + 1, h - 1)
  const row = (r: number) =>
    rgba[4 * (w * r + left) + channel]! * (1 - (x - left)) +
    rgba[4 * (w * r + right) + channel]! * (x - left)
  return row(low) * (1 - (y - low)) + row(high) * (y - low)
}
