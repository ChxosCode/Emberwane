import { DEG, enuToHorizontal } from '../../astronomy/frames'
import { add, dot, magnitude, subtract, type Vec3 } from '../../astronomy/vector'
import { sweptKernel } from '../appearance/optics'
import { scale } from '../physics/path'
import type { TrainSegment } from './types'

export interface Projected {
  readonly segment: TrainSegment & { core: boolean }
  readonly d0: number
  readonly d1: number
  readonly lengthKm: number
  readonly range: number
  readonly center: Vec3
  readonly driftM: number
}

const unit = (v: Vec3) => scale(v, 1 / magnitude(v))

/** Sample the angular light field at nine received-flux quantiles and the
 * most concentrated single packet. Includes crossings and co-located
 * fragments. Small angular separations are approximated by chord lengths. */
function surface(projected: Projected[], flux: number) {
  const candidates: Vec3[] = []
  let running = 0,
    best = 0,
    bright = projected[0]!.center
  for (const p of projected) {
    const s = p.segment
    running += s.flux
    while (candidates.length < 9 && running >= ((candidates.length + 0.5) * flux) / 9)
      candidates.push(p.center)
    const sigma = s.sigmaM / (1000 * p.range)
    const length = magnitude(subtract(unit(s.startEnu), unit(s.endEnu)))
    const concentration = s.flux / (sigma * (sigma + length))
    if (concentration > best) {
      best = concentration
      bright = p.center
    }
  }
  candidates.push(bright)
  const values = new Float64Array(candidates.length)
  for (const p of projected) {
    const s = p.segment
    const a = unit(s.startEnu),
      b = unit(s.endEnu)
    const center = scale(add(a, b), 0.5),
      span = subtract(b, a)
    const length = magnitude(span)
    const sigma = s.sigmaM / (p.range * 1000)
    const radius = 4.5 * sigma
    const limit2 = (radius + length * 0.5) ** 2
    for (let k = 0; k < candidates.length; k++) {
      const offset = subtract(candidates[k]!, center)
      const d2 = dot(offset, offset)
      if (d2 > limit2) continue
      const along = length ? dot(offset, span) / length : 0
      const across = Math.sqrt(Math.max(0, d2 - along ** 2))
      const density = sweptKernel(
        { sigma: [sigma, 1, 1], weight: [1, 0, 0], radius },
        along,
        across,
        length,
      )
      values[k] = values[k]! + s.flux * density
    }
  }
  const peak = Math.max(...values)
  return {
    brightest: enuToHorizontal(candidates[values.indexOf(peak)]!),
    peakSurface: peak * DEG ** 2,
  }
}

export function measure(projected: Projected[], flux: number) {
  if (!flux)
    return {
      centroid: null,
      brightest: null,
      peakSurface: 0,
      sigmaM: 0,
      displacementM: 0,
      lengthKm: 0,
      extentDeg: 0,
      minHeightKm: null,
      maxHeightKm: null,
    }
  let mean = { x: 0, y: 0, z: 0 },
    variance = 0,
    drift = 0
  for (const p of projected) {
    const weight = p.segment.flux / flux
    mean = add(mean, scale(p.center, weight))
    variance += p.segment.sigmaM ** 2 * weight
    drift += p.driftM * weight
  }
  const direction = unit(mean)
  let minHeightKm = Infinity,
    maxHeightKm = -Infinity,
    extentDeg = 0,
    lengthKm = 0
  let running = 0,
    covered = -Infinity
  for (const p of projected) {
    const s = p.segment
    const left = running
    running += s.flux
    if (running < 0.01 * flux || left > 0.99 * flux) continue
    s.core = true
    minHeightKm = Math.min(minHeightKm, s.heightKm)
    maxHeightKm = Math.max(maxHeightKm, s.heightKm)
    for (const endpoint of [s.startEnu, s.endEnu]) {
      const angle = Math.acos(Math.min(1, Math.max(-1, dot(unit(endpoint), direction))))
      extentDeg = Math.max(extentDeg, (2 * (angle + (3 * s.sigmaM) / (p.range * 1000))) / DEG)
    }
    // Coincident parent and grain intervals share a single path. Include
    // only newly covered portions, with each packet's own local stretch.
    if (p.d1 > covered && p.d1 > p.d0) {
      lengthKm += (p.lengthKm * (p.d1 - Math.max(covered, p.d0))) / (p.d1 - p.d0)
      covered = p.d1
    }
  }
  return {
    centroid: enuToHorizontal(direction),
    sigmaM: Math.sqrt(variance),
    displacementM: drift,
    minHeightKm,
    maxHeightKm,
    extentDeg,
    lengthKm,
    ...surface(projected, flux),
  }
}
