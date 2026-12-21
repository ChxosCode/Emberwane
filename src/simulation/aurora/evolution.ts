import { J2000_NOON_UTC_MS } from '../../astronomy/time'
import type { AuroraSettings } from './types'

const turn = 2 * Math.PI
const clamp = (x: number) => Math.max(0, Math.min(x, 1))
export function ease(x: number) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

// Hash each time cell independently. A seek never consumes a random stream.
function variation(key: number, index: number) {
  let x = Math.imul(index, 0x9e3779b1) ^ key
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
function envelope(key: number, cell: number) {
  const i = Math.floor(cell)
  return variation(key, i) * (1 - ease(cell - i)) + variation(key, i + 1) * ease(cell - i)
}

/** Retain time in double precision. Only individually wrapped phases reach WebGL. */
export function auroraUtc(utcMs: number, motion: number, origin = J2000_NOON_UTC_MS) {
  return motion === 1 ? utcMs : origin + (utcMs - origin) * motion
}

const forms = {
  // Independent sheets, strength of folds, degree of local excitation, gain.
  arc: [1, 0.09, 0.06, 0.135],
  curtain: [3, 0.94, 0.53, 0.32],
  active: [3, 1.08, 1.07, 0.39],
  corona: [4, 1, 0.89, 0.35],
  storm: [4, 1.16, 1.24, 0.53],
} as const

export function evolution(settings: AuroraSettings, seconds: number) {
  const [layers, fold, strength, gain] = forms[settings.form]
  const count = settings.bands ?? layers
  const { seed, activity, brightness, kp } = settings
  const quiet = settings.form === 'arc'
  const natural = settings.placement.kind === 'oval'
  const storm = settings.form === 'storm'
  const excitation = strength * activity
  const power = brightness * gain * (natural ? 0.8 + 0.073 * kp : 1)
  const speed = quiet ? 0.35 : storm ? 1.25 : 0.86
  const drift = seconds * (settings.drift ?? 1) + (settings.driftOffsetS ?? 0)
  const waves = seconds * (settings.waves ?? 1) + (settings.wavesOffsetS ?? 0)
  const pulses = seconds * (settings.pulses ?? 1) + (settings.pulsesOffsetS ?? 0)
  const region = envelope(seed + 209, seconds / 943)
  const growth = envelope(seed + 183, seconds / 257)
  const spread = 0.64 + 0.58 * growth + 0.23 * region
  function sheet(layer: number) {
    const key = seed ^ Math.imul(layer + 1, 0x1b873593)
    function phase(id: number, period: number, age: number) {
      return turn * (variation(key, id) + ((age * speed) % period) / period)
    }
    const slow = phase(1, 851, drift)
    const shift = phase(2, -392, drift)
    const roll = phase(3, 128, drift)
    const curl = phase(4, -67, waves)
    const curl2 = phase(5, 39, waves)
    const wave = phase(6, 27, waves)
    const pulse = phase(7, -11.5, pulses)
    const islands = phase(8, 156, drift)
    const diffuse = phase(9, -371, drift)
    const anchor = variation(key, 10) * 32
    const development = envelope(key, seconds / 139)
    const folds =
      (settings.folds ?? 1) * fold * spread * (0.65 + 0.35 * activity) * (0.78 + 0.37 * development)
    const harmonic = (n: number) => Math.round(n / (settings.foldScale ?? 1))
    const kinkFrequency = harmonic(52),
      pleatFrequency = harmonic(76)
    const energy =
      power *
      (layer === 0
        ? 1
        : (0.27 + 0.73 * ease((development - 0.1) / 0.65)) *
          (layer === 1 ? 0.74 : layer === 2 ? 0.61 : 0.34))
    // Whole spatial harmonics close the oval at magnetic longitude zero.
    // A traveling excitation can brighten a quiet section without moving it.
    return (a: number) => {
      const broad = Math.sin(12 * a + slow)
      const bend = Math.sin(24 * a + shift + 0.69 * broad)
      const kink = kinkFrequency * a + roll + 0.77 * bend + 0.44 * Math.sin(17 * a + shift)
      const pleat = pleatFrequency * a + curl + 0.49 * Math.sin(kink)
      const twist = folds * (0.0078 * Math.cos(pleat) + 0.00155 * Math.sin(137 * a + curl2))
      const depth =
        (0.38 * broad + 0.206 * bend) * (quiet ? 0.3 : 1) +
        folds *
          (0.16 * Math.sin(kink) + 0.088 * Math.sin(pleat) + 0.028 * Math.cos(124 * a + curl2))
      const arc = 19 * a + islands + 0.67 * bend
      const zone = 0.5 + 0.5 * Math.sin(arc + 0.66 * Math.sin(37 * a + shift))
      const crest = 92 * a + wave + 0.57 * Math.cos(arc)
      const fast = 191 * a + pulse + 1.05 * Math.cos(crest)
      const local = 0.5 + 0.5 * Math.cos(crest)
      const spark = local * (0.5 + 0.5 * Math.cos(fast))
      const live = Math.max(
        0.035,
        0.18 + 0.94 * ease(zone) + 0.38 * local + excitation * (0.82 * spark - 0.14),
      )
      const green =
        energy * (quiet ? 0.68 + 0.28 * zone : live) * (0.61 + 0.39 * region + 0.28 * growth)
      // The violet leading edge follows short pulses. Upper red emission
      // changes on a much slower clock with broader spatial variation.
      const violet = energy * excitation * (0.05 + spark * spark * 2.9) * (0.5 + 0.6 * zone)
      const red =
        energy *
        (0.16 + 0.84 * (0.5 + 0.5 * Math.sin(14 * a + diffuse + 0.35 * broad)) ** 2) *
        (quiet ? 0.04 : storm ? 0.3 : 0.14)
      const coverage = settings.coverage ?? 1
      const fill = ease((zone + 1.26 * coverage - 1) / 0.26) * Math.min(1, coverage * 5)
      const variation = settings.variation ?? 1
      const localGreen = Math.max(0, energy * 0.65 + (green - energy * 0.65) * variation)
      return {
        depth,
        twist,
        along: (a * 64) / turn + anchor,
        green: fill * localGreen * (settings.green ?? 1),
        violet: fill * violet * (settings.violet ?? 1),
        red: fill * red * (settings.red ?? 1),
      }
    }
  }
  return { count, quiet, excitation, sheet, spread }
}
