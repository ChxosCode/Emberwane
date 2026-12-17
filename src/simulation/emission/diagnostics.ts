import { enuToHorizontal } from '../../astronomy/frames'
import type { Obstruction } from '../visibility/sightings'
import { magnitude } from '../../astronomy/vector'
import { integrateFlight } from '../flights/exposure'
import { receivedIntensity, type FlightObserver } from '../flights/observer'
import type { FlightSolution } from '../solutions'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { redden, type RGB } from './index'
import type { EmissionSource } from './composition'
import type { ExposureSettings } from '../appearance'

/** Linear mixtures retain out-of-gamut contributions until display. */
class Mixture {
  weight = 0
  private r = 0
  private g = 0
  private b = 0

  add(color: RGB, weight: number) {
    this.weight += weight
    this.r += color[0] * weight
    this.g += color[1] * weight
    this.b += color[2] * weight
  }

  color(): RGB | null {
    return this.weight > 0
      ? [this.r / this.weight, this.g / this.weight, this.b / this.weight]
      : null
  }
}

/** Denominator for component shares. Skip color and wavelength work when
 * the whole event is needed only to normalize the selected track's flux. */
export function visibleExposureWeight(
  solution: FlightSolution,
  observer: FlightObserver,
  utcMs: number,
  extinction: number,
  blocked?: Obstruction,
  exposure?: ExposureSettings,
  trackingReference?: FlightSolution,
) {
  let weight = 0
  integrateFlight(
    solution,
    observer,
    utcMs,
    (enu, head, wake, _source, _color, _start, _end, physical = enu) => {
      if (physical.z >= 0) weight += head + wake
    },
    extinction,
    undefined,
    exposure,
    trackingReference,
    blocked,
  )
  return weight
}

/** Instantaneous source and received colors, plus the complete visible
 * history before display gain, pixel spread or camera clipping. Passing a
 * component solution measures only that track, even during its final wake. */
export function emissionReading(
  solution: FlightSolution,
  observer: FlightObserver,
  utcMs: number,
  extinction: number,
  model: EmissionSource,
  blocked?: Obstruction,
  settings?: ExposureSettings,
  trackingReference?: FlightSolution,
) {
  const entryKmS = solution.entry.relativeKmS
  const intrinsic = new Mixture()
  const received = new Mixture()
  const exposure = new Mixture()
  let spectrum: Float64Array | null = null
  let lines = 0

  for (const track of solution.system?.branches ?? [solution]) {
    const state = track.sampleMotion(utcMs)
    if (!state?.intensity) continue
    const weight = state.intensity
    let color: RGB
    let bins: Float64Array
    if ('spectrumAt' in model) {
      const material = model.spectrumAt(utcMs, 'id' in track ? track.id : track.branchId)
      if (!material) continue
      color = material.color
      bins = material.spectrum
      lines += weight * material.lineShare
    } else {
      const speed = magnitude(state.velocity)
      color = model.color(speed, entryKmS)
      bins = model.spectrum(speed, entryKmS)
      lines += weight * model.lineShare(speed, entryKmS)
    }
    intrinsic.add(color, weight)
    spectrum ??= new Float64Array(bins.length)
    for (let i = 0; i < bins.length; i++) spectrum[i] = spectrum[i]! + weight * bins[i]!

    const { enu, occluded } = observer.direction(state.position)
    if (occluded || enu.z < 0) continue
    const direction = enuToHorizontal(enu)
    if (blocked?.(direction)) continue
    const loss = extinctionMag(direction.altitudeDeg, extinction)
    const flux = receivedIntensity(weight, magnitude(enu)) * transmission(loss)
    received.add(redden(color, loss), flux)
  }
  if (spectrum) {
    for (let i = 0; i < spectrum.length; i++) spectrum[i] = spectrum[i]! / intrinsic.weight
  }

  integrateFlight(
    solution,
    observer,
    utcMs,
    (enu, head, wake, _, color, _start, _end, physical = enu) => {
      if (color && physical.z >= 0) exposure.add(color, head + wake)
    },
    extinction,
    model,
    settings,
    trackingReference,
    blocked,
  )
  return {
    intrinsic: intrinsic.color(),
    received: received.color(),
    exposure: exposure.color(),
    /** Visible shutter plus wake in zero-magnitude reference units. */
    exposureWeight: exposure.weight,
    spectrum,
    lineShare: intrinsic.weight > 0 ? lines / intrinsic.weight : null,
  }
}
