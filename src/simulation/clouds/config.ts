import { airProfile } from '../optics/profile.ts'
import { defaultStructure } from './morphology.ts'
import {
  active,
  applyWeatherPreset,
  weather,
  type Layer,
  type Movement,
  type Region,
  type Weather,
} from './weather.ts'

// One continuous set of controls. Presets are points in this space, not
// different noise algorithms. Keep 37 / 2.9 / 50 at Phase A's CL02 defaults.
export const cloudRanges = {
  coverage: ['Coverage', 0, 70, 1, ''],
  scale: ['Formation size', 1.4, 4.5, 0.1, ' km'],
  development: ['Development', 0, 100, 1, '%'],
  speed: ['Wind speed', 0, 30, 1, ' m/s'],
  heading: ['Wind direction', 0, 359, 1, '°'],
} as const
export type CloudInput = keyof typeof cloudRanges
export type CloudValues = Record<CloudInput, number>

export const cloudPresets = {
  clear: { name: 'Manual only', coverage: 0, scale: 2.9, development: 50, speed: 12, heading: 74 },
  sparse: { name: 'Sparse', coverage: 16, scale: 2.4, development: 35, speed: 9, heading: 74 },
  scattered: {
    name: 'Scattered',
    coverage: 37,
    scale: 2.9,
    development: 50,
    speed: 12,
    heading: 74,
  },
  broken: { name: 'Broken', coverage: 48, scale: 3.5, development: 58, speed: 15, heading: 95 },
  heavy: {
    name: 'Heavy broken',
    coverage: cloudRanges.coverage[2],
    scale: 4.1,
    development: 62,
    speed: 18,
    heading: 108,
  },
} satisfies Record<string, CloudValues & { name: string }>
export type CloudPreset = keyof typeof cloudPresets

// Small, tall clouds overlap strongly along oblique lines of sight.
// Use the upper part of the artist's slider to approach a gentler density
// limit for those combinations. The lower range keeps the B reference
// unchanged. This estimates typical openings, never changes the sky
// based on viewing direction or checks for a particular meteor.
export function coverSlope(size: number, d: number) {
  const cap = 73 + 0.55 * (size - 2.9) - d ** 1.65 * (12 + 5 * Math.max(0, 2.9 - size))
  const pivot = cloudPresets.scattered.coverage
  return (cap - pivot) / (cloudRanges.coverage[2] - pivot)
}

function bounded(key: CloudInput, value: number) {
  const [, min, max] = cloudRanges[key]
  if (!Number.isFinite(value)) throw RangeError('Invalid weather input')
  return Math.max(min, Math.min(value, max))
}

// The coefficients below are part of cloud revision 1. Never accept an
// independently supplied thickness, extinction, generator or second layer.
export function cloudParameters(layer: Layer, values: CloudValues) {
  const { coverage, scale, development, speed, heading } = values
  const wind = { speed: bounded('speed', speed), heading: bounded('heading', heading) }
  const size = bounded('scale', scale)
  const d = bounded('development', development) / 100
  const delta = size - 2.9
  const pivot = cloudPresets.scattered.coverage
  const nominal = bounded('coverage', coverage)
  const amount = nominal <= pivot ? nominal : pivot + (nominal - pivot) * coverSlope(size, d)
  const low = {
    ...layer,
    ...wind,
    family: 'Cumulus' as const,
    front: false,
    coverage: amount,
    scale: size,
    // Larger formations grow more slowly. Development adds height, some
    // optical thickness, and a little relief beneath a shared cloud base.
    base: 1.6 - 0.3 * (d - 0.5) - 0.09 * delta,
    thickness: (0.45 + 0.39 * d + 0.82 * d * d) * (1 + 0.11 * delta),
    depth: 5.2 + 0.4 * delta + 3.6 * (d - 0.5),
    evolution: 1 - 0.125 * delta + 0.32 * (d - 0.5),
  }
  const shape = {
    ...defaultStructure(),
    development: d,
    clustering: 0.5 + 0.13 * delta,
    billow: 0.5 + 0.08 * delta,
    variation: 0.34 + 0.32 * d,
    erosion: 0.5 + 0.055 * delta,
    lifecycle: 0.35 + 0.3 * d,
  }
  return { low, shape }
}

export function cloudPreset(v: CloudValues): CloudPreset | '' {
  return (
    (Object.keys(cloudPresets) as CloudPreset[]).find((key) =>
      (Object.keys(cloudRanges) as CloudInput[]).every((k) => v[k] === cloudPresets[key][k]),
    ) ?? ''
  )
}

/** Portable local weather, measured from the configured observation start.
 * Region times and movement phase use elapsed seconds, offsets use km.
 * Device quality, site geometry and runtime resources stay outside it. */
export interface CloudConfig extends Readonly<CloudValues> {
  readonly revision: 1
  readonly enabled: boolean
  readonly seed: number
  readonly phase: Movement
  readonly regions: readonly Region[]
  readonly nextId: number
}

function controls({ coverage, scale, development, speed, heading }: CloudValues) {
  return { coverage, scale, development, speed, heading }
}

export function defaultClouds(preset: CloudPreset = 'scattered'): CloudConfig {
  return Object.freeze({
    revision: 1,
    enabled: false,
    seed: 153,
    ...controls(cloudPresets[preset]),
    phase: Object.freeze({ at: 0, offset: Object.freeze({ x: 0, z: 0 }), evolution: 0 }),
    regions: Object.freeze([]),
    nextId: 1,
  })
}

// Also usable while Off or with an empty manual sky. Only the radius
// depends on the site, and air extinction is not a cloud setting.
export function cloudField(c: CloudConfig, epochUtcMs: number, elevationM: number): Weather {
  const base = weather('clear', c.seed, epochUtcMs, airProfile(0.2, elevationM))
  const { low, shape } = cloudParameters(base.low, c)
  return {
    ...base,
    low: { ...low, phase: c.phase },
    high: { ...base.high, depth: 0 },
    regions: c.regions,
    nextId: c.nextId,
    artistic: 'evolved',
    morphology: { version: 1, generator: 'sculpted', low: shape, high: defaultStructure() },
  }
}

export function resolveClouds(
  c: CloudConfig | undefined,
  epochUtcMs: number,
  elevationM: number,
): Weather | null {
  if (!c?.enabled) return null
  const field = cloudField(c, epochUtcMs, elevationM)
  return active(field, 'low') ? field : null
}

// Re-anchor the current analytic motion before changing wind, evolution or
// height. The same values can be replayed at a different observation epoch.
export function applyCloudPreset(
  c: CloudConfig,
  preset: CloudPreset,
  elapsedMs: number,
  elevationM = 0,
): CloudConfig {
  return adjustCloudControls(c, cloudPresets[preset], elapsedMs, elevationM)
}

export function adjustCloudControls(
  c: CloudConfig,
  patch: Partial<CloudValues>,
  elapsedMs: number,
  elevationM = 0,
): CloudConfig {
  const values = controls(c)
  let changed = false
  for (const key of Object.keys(cloudRanges) as CloudInput[]) {
    if (patch[key] === undefined) continue
    const n = bounded(key, patch[key])
    values[key] = cloudRanges[key][3] === 1 ? Math.round(n) : n
    if (values[key] !== c[key]) changed = true
  }
  if (!changed) return c
  // Coverage alone changes the mask. Keep the exact phase, including
  // offsets from prior edits, for reversible changes to that mask.
  if (
    values.scale === c.scale &&
    values.development === c.development &&
    values.speed === c.speed &&
    values.heading === c.heading
  )
    return Object.freeze({ ...c, ...values })
  const w = cloudField(c, 0, elevationM)
  const { low } = cloudParameters(w.low, values)
  const next = applyWeatherPreset(w, { low, high: w.high }, elapsedMs)
  return Object.freeze({ ...c, ...values, phase: next.low.phase, regions: next.regions })
}
