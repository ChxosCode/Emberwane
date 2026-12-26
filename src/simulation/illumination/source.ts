import { enuToHorizontal, type Horizontal } from '../../astronomy/frames'
import { magnitude } from '../../astronomy/vector'
import { exposurePresets, type ExposureSettings } from '../appearance'
import { neutralColor, redden } from '../emission'
import type { EmissionSource } from '../emission/composition'
import { receivedIntensity, type FlightObserver } from '../flights/observer'
import { beamFraction, type DirectBeam } from '../flights/transmission'
import { LIGHT_HISTORY_MS } from '../flights/shutter'
import type { FlightBranch } from '../fragmentation/types'
import type { FlightSolution, MotionSolution, MotionSample } from '../solutions'
import { previousUtc } from '../solutions/interpolation'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { ZERO_LUX } from '../visibility/environment'
import type { FlashSample, FlashSettings, FlashSource, SurfaceBeam } from './types'

type Track = FlightBranch | FlightSolution | MotionSolution
type Visit = (motion: MotionSample, at: number, weight: number, id?: string) => void

/** Average emitted light over the trailing shutter. A parent gives up its
 * endpoint to its children. The integration weight still spans the whole
 * interval right up to that boundary, including a fractional last slice. */
function integrate(track: Track, utcMs: number, exposure: ExposureSettings, visit: Visit) {
  const { shutterMs, taper } = exposure
  const start = 'startMs' in track ? track.startMs : track.onsetMs
  const id = 'id' in track ? track.id : undefined
  if (utcMs < start || utcMs > track.endMs + shutterMs) return
  if (!shutterMs) {
    const motion = track.sampleMotion(utcMs)
    if (motion?.intensity) visit(motion, utcMs, 1, id)
    return
  }
  const lo = Math.max(0, utcMs - track.endMs)
  const hi = Math.min(shutterMs, utcMs - start)
  if (hi <= lo) return
  const end =
    track.termination === 'split' || track.termination === 'release'
      ? previousUtc(track.endMs)
      : track.endMs
  function node(age: number) {
    const at = Math.min(end, Math.max(start, utcMs - age))
    const motion = track.sampleMotion(at)
    return { at, age, motion, power: motion?.intensity ?? 0, weight: 0 }
  }
  type Node = ReturnType<typeof node>
  function emit({ at, age, motion, weight }: Node) {
    const w = (weight * (taper ? 2 * (1 - age / shutterMs) : 1)) / shutterMs
    if (motion?.intensity && w > 0) visit(motion, at, w, id)
  }
  // Simpson weights are shared at adjacent endpoints. Split steep or
  // curved power histories more finely, independently of viewing conditions.
  function interval(a: Node, b: Node, depth: number) {
    const m = node((a.age + b.age) / 2)
    const peak = Math.max(a.power, m.power, b.power)
    if (
      depth < 10 &&
      a.at > m.at &&
      m.at > b.at &&
      peak &&
      (Math.abs(a.power - b.power) > 0.3 * peak ||
        Math.abs(a.power - 2 * m.power + b.power) > 0.01 * peak)
    ) {
      interval(a, m, depth + 1)
      interval(m, b, depth + 1)
      return
    }
    const weight = (b.age - a.age) / 6
    a.weight += weight
    m.weight = 4 * weight
    b.weight += weight
    emit(a)
    emit(m)
  }
  const step = Math.min(4, shutterMs / 4)
  const peak = utcMs - track.peakMs
  let a = node(lo)
  while (a.age < hi) {
    const b = node(Math.min(a.age + step, hi, peak > a.age ? peak : hi))
    if (b.age <= a.age) break
    interval(a, b, 0)
    a = b
  }
  emit(a)
}

/** Physical flash sources and direct illuminance for one whole Thermal
 * history. Samples retain their original directions and intrinsic light,
 * even where terrain blocks the source from the observer. */
export function sampleFlash(
  solution: FlightSolution | MotionSolution,
  utcMs: number,
  observer: FlightObserver,
  settings: FlashSettings,
  extinction: number,
  exposure: ExposureSettings = exposurePresets.instant,
  emission?: EmissionSource | null,
  blocked?: (direction: Horizontal) => boolean,
  onBeam?: (beam: SurfaceBeam, clearLux: number) => void,
  beamPass?: DirectBeam,
): FlashSample {
  if (
    ('branchId' in solution && solution.branchId) ||
    (solution.model !== 'thermal' && solution.model !== 'experiment')
  )
    throw new RangeError('Illumination requires a whole Thermal flight or thermal experiment')
  const zero = ZERO_LUX * 10 ** (-0.4 * settings.visualOffsetMag)
  if (!(
    Number.isFinite(utcMs) &&
    Number.isFinite(zero) &&
    zero > 0 &&
    Number.isFinite(extinction) &&
    extinction >= 0 &&
    exposure.shutterMs >= 0 &&
    exposure.shutterMs <= LIGHT_HISTORY_MS &&
    typeof exposure.taper === 'boolean'
  ))
    throw new RangeError('Invalid illumination time, photometry or exposure')

  const sources: FlashSource[] = []
  let opticalW = 0,
    normalLux = 0,
    horizontalLux = 0
  let x = 0,
    y = 0,
    z = 0
  const visit: Visit = (motion, at, weight, id) => {
    // sampleMotion has already included group multiplicity. Preserve the
    // signed, unit-luminance source tint before either optical path.
    const intensity = weight * motion.intensity
    opticalW += intensity * solution.photometry.zeroMagnitudeW
    const lux100 = intensity * zero
    const color = !emission
      ? neutralColor
      : 'colorAt' in emission
        ? emission.colorAt(at, id)
        : emission.color(magnitude(motion.velocity), solution.entry.relativeKmS)
    const { enu, occluded } = observer.direction(motion.position)
    sources.push({ enu, lux100, color })
    const range = magnitude(enu)
    if (!range) return
    const incident = receivedIntensity(lux100, range)
    const w = incident / range
    x += w * enu.x
    y += w * enu.y
    z += w * enu.z
    if (occluded || enu.z < 0) return
    const dir = enuToHorizontal(enu)
    const masked = blocked?.(dir) ?? false
    const loss = extinctionMag(dir.altitudeDeg, extinction)
    // Apply the finite beam at the shutter node before accumulation. Keep
    // intrinsic sources above, even if no direct light reaches the site.
    const clear = incident * transmission(loss)
    const direct = clear * (beamPass ? beamFraction(beamPass, enu, at) : 1)
    if (onBeam && clear > 0) {
      onBeam(
        {
          direction: { x: enu.x / range, y: enu.y / range, z: enu.z / range },
          normalLux: direct,
          color: redden(color, loss),
          blocked: masked,
        },
        clear,
      )
    }
    if (masked) return
    normalLux += direct
    horizontalLux += direct * (enu.z / range)
  }
  for (const track of solution.system?.branches ?? [solution])
    integrate(track, utcMs, exposure, visit)
  const direction = x || y || z ? enuToHorizontal({ x, y, z }) : null
  return { sources, opticalW, normalLux, horizontalLux, direction }
}
