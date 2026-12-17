import { neutralColor, spectrumColor, type RGB } from './colorimetry'
import { background, lineSpectrum } from './spectrum'

export {
  firstNm,
  lastNm,
  samples,
  neutralColor,
  spectrumColor,
  spectrumY,
  redden,
  swatch,
  type RGB,
} from './colorimetry'
export { lineGroups } from './spectrum'

export const emissionVersion = 1

export interface EmissionSettings {
  /** Relative integrated intensities of two groups, with Mg I fixed at 1. */
  readonly sodium: number
  readonly iron: number
  /** Fraction of modeled photopic luminance represented by all three groups. */
  readonly lines: number
  readonly evolution: boolean
}

const geminid: EmissionSettings = Object.freeze({
  sodium: 0.24,
  iron: 0.29,
  lines: 0.5,
  evolution: false,
})

/** The two observed Na/Mg medians hold Fe/Mg and assumed line share fixed. */
export const emissionProfiles = Object.freeze({
  geminid,
  normal: Object.freeze({ ...geminid, sodium: 0.56 }),
  neutral: Object.freeze({ ...geminid, lines: 0 }),
  depleted: Object.freeze({ ...geminid, sodium: 0 }),
})
export type EmissionProfileId = keyof typeof emissionProfiles

export interface EmissionModel {
  readonly version: typeof emissionVersion
  readonly settings: EmissionSettings
  lineShare(speedKmS: number, entryKmS: number): number
  color(speedKmS: number, entryKmS: number): RGB
  /** Caller-owned relative energy from 380 through 780 nm, normalized to Y=1. */
  spectrum(speedKmS: number, entryKmS: number): Float64Array
}

function blend(color: RGB, share: number): RGB {
  if (!share) return neutralColor
  return [1 + (color[0] - 1) * share, 1 + (color[1] - 1) * share, 1 + (color[2] - 1) * share]
}

/** Pre-integrate the line group once per settings change. The render loop
 * only interpolates unit-luminance colors. A full spectrum is optional. */
export function compileEmission(input: EmissionSettings): EmissionModel {
  const { sodium, iron, lines, evolution } = input
  if (
    ![sodium, iron, lines].every((x) => Number.isFinite(x) && x >= 0) ||
    lines > 1 ||
    typeof evolution !== 'boolean'
  )
    throw new RangeError('Invalid emission settings')
  const settings = Object.freeze({ sodium, iron, lines, evolution })
  const spectrum = lineSpectrum(sodium, iron)
  const color = spectrumColor(spectrum)
  const constant = Object.freeze(blend(color, lines))

  // Experimental proxy for fading contrast of the selected groups during
  // deceleration. Use the original entry speed throughout a fragment lineage.
  function lineShare(speedKmS: number, entryKmS: number) {
    if (!(Number.isFinite(speedKmS) && speedKmS >= 0 && Number.isFinite(entryKmS) && entryKmS > 0))
      throw new RangeError('Invalid emission speed')
    return evolution ? lines * Math.min(1, speedKmS / entryKmS) ** 2 : lines
  }
  return Object.freeze({
    version: emissionVersion,
    settings,
    lineShare,
    color(speedKmS: number, entryKmS: number) {
      const share = lineShare(speedKmS, entryKmS)
      return share === lines ? constant : blend(color, share)
    },
    spectrum(speedKmS: number, entryKmS: number) {
      const share = lineShare(speedKmS, entryKmS)
      return spectrum.map((value, i) => value * share + background[i]! * (1 - share))
    },
  })
}
