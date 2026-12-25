import type { ObserverSite } from '../../astronomy/earth'
import { J2000_NOON_UTC_MS } from '../../astronomy/time'
import type { AuroraControls, AuroraSettings } from './types'

export const auroraPresets = {
  arc: 'Quiet arc',
  curtain: 'Draped curtains',
  active: 'Active bands',
  corona: 'Overhead corona',
  storm: 'Auroral storm',
  creative: 'Creative storm',
} as const
export type AuroraPreset = keyof typeof auroraPresets
export type AuroraConfig = Omit<AuroraSettings, 'quality'> &
  AuroraControls & {
    readonly preset: AuroraPreset
    readonly motionOriginUtcMs: number
  }

/** Starting values for the live editor, preset selection and Restore preset. */
export function defaultAurora(preset: AuroraPreset = 'curtain'): AuroraConfig {
  const base = referenceAurora(preset)
  return Object.freeze({
    ...base,
    bands: preset === 'curtain' ? 2 : base.bands,
    motion: 1.3,
    brightness: 0.9,
    activity: 1.5,
    coverage: 0.7,
    baseKm: 133,
    inclinationDeg: 13,
    folds: 0.7,
    foldScale: 1.3,
    variation: 1.5,
    drift: 1.5,
    waves: 1.5,
    rays: 0.2,
    definition: 0.2,
    saturation: 1.15,
    glow: 1.5,
  })
}

const referencePresets = {
  arc: [1, 1, 1729],
  curtain: [3, 3, 222],
  active: [5, 3, 150],
  corona: [2, 4, 222],
  storm: [9, 4, 770],
  creative: [9, 4, 770],
} as const

/** Fixed Milestone 9 inputs for guided skies and measured comparisons. */
export function referenceAurora(preset: AuroraPreset = 'curtain'): AuroraConfig {
  const [kp, bands, seed] = referencePresets[preset]
  return Object.freeze({
    revision: 1,
    enabled: false,
    preset,
    form: preset === 'creative' ? 'storm' : preset,
    placement: Object.freeze({ kind: 'oval' as const }),
    seed,
    kp,
    bands,
    motion: 1,
    motionOriginUtcMs: J2000_NOON_UTC_MS,
    phaseUtcMs: J2000_NOON_UTC_MS,
    driftOffsetS: 0,
    wavesOffsetS: 0,
    pulsesOffsetS: 0,
    brightness: 1,
    activity: 1,
    coverage: 1,
    baseKm: 100,
    extentKm: 320,
    inclinationDeg: 10,
    folds: 1,
    foldScale: 1,
    thickness: 1,
    variation: 1,
    green: 1,
    red: 1,
    violet: 1,
    drift: 1,
    waves: 1,
    pulses: 1,
    rays: 1,
    definition: 1,
    saturation: 1,
    glow: 1,
    palette: 'simulated',
    lowerColor: '#ff469b',
    primaryColor: '#54ee83',
    upperColor: '#dc405f',
  })
}

function plain(v: unknown, keys: readonly string[]): v is Record<string, unknown> {
  if (
    !v ||
    typeof v !== 'object' ||
    Object.getPrototypeOf(v) !== Object.prototype ||
    Reflect.ownKeys(v).length !== keys.length
  )
    return false
  return keys.every((k) => {
    const d = Object.getOwnPropertyDescriptor(v, k)
    return d?.enumerable && 'value' in d
  })
}
function range(n: unknown, lo: number, hi: number): n is number {
  return typeof n === 'number' && n >= lo && n <= hi
}
function placement(v: unknown): AuroraSettings['placement'] | null {
  if (plain(v, ['kind']) && v.kind === 'oval') return Object.freeze({ kind: 'oval' })
  if (
    !plain(v, ['kind', 'anchor', 'bearingDeg', 'distanceKm']) ||
    v.kind !== 'creative' ||
    !range(v.bearingDeg, 0, 360) ||
    !range(v.distanceKm, 10, 1000)
  )
    return null
  const a = v.anchor
  if (
    !plain(a, ['latitudeDeg', 'longitudeDeg', 'elevationM']) ||
    !range(a.latitudeDeg, -90, 90) ||
    !range(a.longitudeDeg, -180, 180) ||
    !range(a.elevationM, -500, 10000)
  )
    return null
  const anchor: ObserverSite = Object.freeze({
    latitudeDeg: a.latitudeDeg,
    longitudeDeg: a.longitudeDeg,
    elevationM: a.elevationM,
  })
  return Object.freeze({
    kind: 'creative',
    anchor,
    bearingDeg: v.bearingDeg,
    distanceKm: v.distanceKm,
  })
}
// Saved skies supply every field. Use a stable key order across editor changes.
const template = referenceAurora()
const limits: Record<string, readonly [number, number]> = {
  seed: [0, 999999],
  kp: [0, 9],
  coverage: [0, 1],
  bands: [1, 4],
  baseKm: [80, 200],
  extentKm: [20, 400],
  inclinationDeg: [-40, 40],
  foldScale: [0.25, 3],
  thickness: [0.1, 2],
  motionOriginUtcMs: [-1e13, 1e13],
  phaseUtcMs: [-1e14, 1e14],
  driftOffsetS: [-1e12, 1e12],
  wavesOffsetS: [-1e12, 1e12],
  pulsesOffsetS: [-1e12, 1e12],
}
const keys = Object.keys(template)
const numbers = keys.filter((k) => typeof template[k as keyof AuroraConfig] === 'number')
export function parseAurora(input: unknown): AuroraConfig | null {
  if (
    !plain(input, keys) ||
    input.revision !== 1 ||
    typeof input.enabled !== 'boolean' ||
    typeof input.preset !== 'string' ||
    !Object.hasOwn(auroraPresets, input.preset) ||
    input.form !== (input.preset === 'creative' ? 'storm' : input.preset) ||
    (input.palette !== 'simulated' && input.palette !== 'custom')
  )
    return null
  for (const k of numbers) {
    const [min, max] = limits[k] ?? [0, 2]
    if (!range(input[k], min, max)) return null
  }
  if (
    !Number.isInteger(input.bands) ||
    !Number.isInteger(input.seed) ||
    !Number.isInteger(input.kp)
  )
    return null
  for (const key of ['lowerColor', 'upperColor', 'primaryColor']) {
    const c = input[key]
    if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)) return null
  }
  const p = placement(input.placement)
  if (!p) return null
  // Canonical order keeps imported settings and worker provenance stable.
  return Object.freeze({ ...template, ...input, placement: p })
}

/** Only the simulation crosses a worker boundary. Contain presentation and
 * quality changes so they cannot invalidate scientific reports. */
export function auroraScience(config: AuroraConfig): AuroraSettings | undefined {
  if (!config.enabled || !config.brightness || !config.coverage) return undefined
  const {
    revision,
    form,
    placement,
    seed,
    kp,
    activity,
    brightness,
    coverage,
    enabled,
    motion,
    motionOriginUtcMs,
    phaseUtcMs,
    driftOffsetS,
    wavesOffsetS,
    pulsesOffsetS,
    drift,
    waves,
    pulses,
    bands,
    baseKm,
    extentKm,
    inclinationDeg,
    folds,
    foldScale,
    thickness,
    variation,
    green,
    red,
    violet,
  } = config
  return Object.freeze({
    revision,
    form,
    placement,
    seed,
    kp,
    activity,
    brightness,
    coverage,
    enabled,
    motion,
    motionOriginUtcMs,
    phaseUtcMs,
    driftOffsetS,
    wavesOffsetS,
    pulsesOffsetS,
    drift,
    waves,
    pulses,
    bands,
    baseKm,
    extentKm,
    inclinationDeg,
    folds,
    foldScale,
    thickness,
    variation,
    green,
    red,
    violet,
    quality: 'standard',
  })
}
