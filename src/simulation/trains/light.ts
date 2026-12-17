import { compositionProfiles } from '../composition'
import { firstNm, samples, spectrumColor, type RGB } from '../emission'
import { field, stride } from './deposition'
import { checkSettings } from './settings'
import type { TrainRecord, TrainSettings } from './types'

const ci = compositionProfiles.ci.fractions

/** Phenomenological basis colors, each normalized to photopic Y=1.
 * Keep a neutral contribution for unmodeled radiation in both stages. */
function basis(centerNm: number, widthNm: number): RGB {
  const spectrum = Float64Array.from({ length: samples }, (_, i) =>
    Math.exp(-0.5 * ((firstNm + i - centerNm) / widthNm) ** 2),
  )
  return spectrumColor(spectrum)
}
const oxygen = basis(557.7, 1),
  ironOxide = basis(600, 48),
  sodium = basis(589.2, 1),
  magnesium = basis(518, 1)

/** One quadrature point per packet. During flight use only the fraction
 * already released, including the corresponding partial time and height. */
export function illuminate(a: Float64Array, i: number, utcMs: number, s: TrainSettings) {
  const start = a[i + field.start]!
  const fraction = Math.min(1, (utcMs - start) / (a[i + field.end]! - start))
  const ageS = (utcMs - start - fraction * (a[i + field.utc]! - start)) / 1000
  const heightKm = a[i + field.h0]! + fraction * (a[i + field.height]! - a[i + field.h0]!)
  const response = fraction * Math.exp(-0.5 * ((heightKm - s.centerKm) / s.spreadKm) ** 2)
  const afterglow =
    response * s.afterglow * 1e-5 * a[i + field.energyJ]! * Math.exp(-ageS / s.afterglowS)
  const metals = response * s.persistent * s.ozone * 0.006 * Math.exp(-ageS / s.decayS)
  const rise = -Math.expm1(-ageS / s.riseS)
  const iron = (metals * 0.8 * a[i + field.iron]!) / ci.iron
  const sodium = (metals * 0.12 * a[i + field.sodium]!) / ci.sodium
  const magnesium = (metals * 0.08 * a[i + field.magnesium]!) / ci.magnesium
  const available = iron + sodium + magnesium
  const persistent = available * rise
  return {
    fraction,
    ageS,
    heightKm,
    afterglow,
    fe: iron * rise,
    na: sodium * rise,
    mg: magnesium * rise,
    reserve: available * (1 - rise),
    persistent,
    light: afterglow + persistent,
  }
}

export function trainColor({ afterglow, fe, na, mg, light }: ReturnType<typeof illuminate>): RGB {
  const channel = (i: 0 | 1 | 2) =>
    0.32 +
    0.68 *
      ((oxygen[i] * afterglow + ironOxide[i] * fe + sodium[i] * na + magnesium[i] * mg) / light)
  return [channel(0), channel(1), channel(2)]
}

function sum(record: TrainRecord, utcMs: number, settings: TrainSettings) {
  checkSettings(settings)
  if (!Number.isFinite(utcMs)) throw new RangeError('Invalid train time')
  const a = record.deposits
  let afterglow = 0,
    persistent = 0,
    reserve = 0
  for (let i = 0; i < a.length; i += stride) {
    if (utcMs <= a[i + field.start]!) continue
    const light = illuminate(a, i, utcMs, settings)
    afterglow += light.afterglow
    persistent += light.persistent
    reserve += light.reserve
  }
  return { afterglow, persistent, reserve }
}

/** Intrinsic signal at the reference distance with no observer losses. */
export function trainCurve(record: TrainRecord, utcMs: number, settings: TrainSettings) {
  const { afterglow, persistent } = sum(record, utcMs, settings)
  return { afterglow, persistent, light: afterglow + persistent }
}

/** After the last deposit all packets follow the same three time constants.
 * Cache the two signals and the yet-to-rise fraction at that UTC. This
 * keeps long time plots constant-cost per point without subtracting nearly
 * equal exponentials or exponentiating a calendar timestamp. */
export function trainHistory(record: TrainRecord, settings: TrainSettings) {
  const s = { ...settings }
  const end = sum(record, record.endMs, s)
  return (utcMs: number) => {
    if (!Number.isFinite(utcMs)) throw new RangeError('Invalid train time')
    if (utcMs < record.endMs) return trainCurve(record, utcMs, s)
    const t = (utcMs - record.endMs) / 1000
    const afterglow = end.afterglow * Math.exp(-t / s.afterglowS)
    const persistent =
      (end.persistent - end.reserve * Math.expm1(-t / s.riseS)) * Math.exp(-t / s.decayS)
    return { afterglow, persistent, light: afterglow + persistent }
  }
}
