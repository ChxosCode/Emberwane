import { compositionProfiles, type CompositionModel } from '../composition'
import type { FlightSolution } from '../solutions'
import { emissionProfiles, type EmissionModel, type EmissionSettings } from './index'
import { neutralColor, spectrumColor, spectrumY, type RGB } from './colorimetry'
import { background, lineEnergy } from './spectrum'

/** Background-subtracted group areas in relative units on the flight's
 * broadband power scale. These are neither abundances nor line watts. */
export interface LineSignals {
  readonly sodium: number
  readonly magnesium: number
  readonly iron: number
}

type Controls = Pick<EmissionSettings, 'lines' | 'evolution'>
export interface MaterialEmission {
  readonly version: 1
  readonly settings: Controls
  readonly composition: CompositionModel
  readonly entryId: string
  /** Omit the branch ID for a simultaneous sum over the whole event. */
  signals(utcMs: number, branchId?: string): LineSignals
  /** Fast path for the virtual shutter. */
  colorAt(utcMs: number, branchId?: string): RGB
  /** Full wavelength distribution for a luminous sample in the inspector. */
  spectrumAt(
    utcMs: number,
    branchId?: string,
  ): {
    color: RGB
    spectrum: Float64Array
    lineShare: number
  } | null
}
export type EmissionSource = EmissionModel | MaterialEmission

function response(bins: Float64Array) {
  return { y: spectrumY(bins), color: spectrumColor(bins) }
}
const na = response(lineEnergy(1, 0, 0))
const mg = response(lineEnergy(0, 1, 0))
const fe = response(lineEnergy(0, 0, 1))

// Assume a uniform CI analogue has the same relative line strengths as
// the fixed Geminid example. This comparison sets three effective yields,
// with no dependence on the user's new inventory or its subsequent loss.
const ci = compositionProfiles.ci.fractions
const survey = emissionProfiles.geminid
const referenceY = na.y * survey.sodium + mg.y + fe.y * survey.iron
const yields = {
  sodium: survey.sodium / (ci.sodium * referenceY),
  magnesium: 1 / (ci.magnesium * referenceY),
  iron: survey.iron / (ci.iron * referenceY),
}

interface Light {
  sodium: number
  magnesium: number
  iron: number
  opticalW: number
}

// Precomputed signed linear colors exactly reproduce integration of the
// full mixture. Never clip a negative channel while adding components.
function colorOf(light: Light): RGB {
  if (!light.opticalW) return neutralColor
  const n = (light.sodium * na.y) / light.opticalW
  const m = (light.magnesium * mg.y) / light.opticalW
  const f = (light.iron * fe.y) / light.opticalW
  if (!n && !m && !f) return neutralColor
  const channel = (i: number) =>
    1 + n * (na.color[i]! - 1) + m * (mg.color[i]! - 1) + f * (fe.color[i]! - 1)
  return [channel(0), channel(1), channel(2)]
}

/** Bind only to a selected diagnostic flight. Retain the original light
 * curve, heating and dynamics. No changes to the compact sky are required. */
export function compileMaterialEmission(
  solution: FlightSolution,
  composition: CompositionModel,
  { lines, evolution }: Controls,
): MaterialEmission {
  if (composition.solution.sampleMotion !== solution.sampleMotion)
    throw new RangeError('Composition belongs to another flight solution')
  if (!(lines >= 0 && lines <= 1 && Number.isFinite(lines)) || typeof evolution !== 'boolean')
    throw new RangeError('Invalid material emission controls')
  const tracks = new Map(composition.branches.map((b) => [b.id, b]))
  const entryKmS = solution.entry.relativeKmS

  function add(total: Light, branch: CompositionModel['branches'][number], utcMs: number) {
    const state = branch.emission(utcMs)
    if (!state || !state.opticalW) return
    total.opticalW += state.opticalW
    if (!lines || !state.dissipationKW) return
    const { rateMgS, speedKmS } = state
    // (mg/s) × (km/s)² = W. Weight the tracked vapor by the kinetic
    // loss term, declining smoothly to zero during drag-only heating.
    const kinetic = (0.5 * speedKmS ** 2) / (state.dissipationKW * 1000)
    const n = rateMgS.sodium * yields.sodium * kinetic
    const m = rateMgS.magnesium * yields.magnesium * kinetic
    const f = rateMgS.iron * yields.iron * kinetic
    // A metal-rich sample can reach the chosen ceiling. Cap the three
    // groups together to preserve their ratios and leave a neutral balance.
    const y = na.y * n + mg.y * m + fe.y * f
    const fade = evolution ? Math.min(1, speedKmS / entryKmS) ** 2 : 1
    const scale = (state.opticalW * lines * fade) / Math.max(1, y)
    total.sodium += n * scale
    total.magnesium += m * scale
    total.iron += f * scale
  }

  function lightAt(utcMs: number, id?: string) {
    const total = { sodium: 0, magnesium: 0, iron: 0, opticalW: 0 }
    if (id) {
      const track = tracks.get(id)
      if (track) add(total, track, utcMs)
    } else {
      for (const track of composition.branches) add(total, track, utcMs)
    }
    return total
  }

  return Object.freeze<MaterialEmission>({
    version: 1,
    settings: Object.freeze({ lines, evolution }),
    composition,
    entryId: solution.entry.id,
    signals(utcMs, id) {
      const { sodium, magnesium, iron } = lightAt(utcMs, id)
      return { sodium, magnesium, iron }
    },
    colorAt(utcMs, id) {
      return lines ? colorOf(lightAt(utcMs, id)) : neutralColor
    },
    spectrumAt(utcMs, id) {
      const light = lightAt(utcMs, id)
      const w = light.opticalW
      if (!w) return null
      const spectrum = lineEnergy(light.sodium / w, light.magnesium / w, light.iron / w)
      const lineShare = Math.min(1, spectrumY(spectrum))
      for (let i = 0; i < spectrum.length; i++)
        spectrum[i] = spectrum[i]! + (1 - lineShare) * background[i]!
      return { color: colorOf(light), lineShare, spectrum }
    },
  })
}
