/** Display only. Values passed to solvers, inputs and graph geometry keep their original units. */
type Reading = number | null | undefined
const absent = '—'
const finite = (value: Reading): value is number => value != null && Number.isFinite(value)

// Build once per precision, never once per sample in the animation loop.
function formatter(options: (digits: number) => Intl.NumberFormatOptions) {
  const cache = new Map<number, Intl.NumberFormat>()
  return (value: number, digits: number) => {
    let format = cache.get(digits)
    if (!format) {
      format = new Intl.NumberFormat('en-US', options(digits))
      cache.set(digits, format)
    }
    return format.format(value || 0).replace(/^-/, '−')
  }
}
const grouped = formatter((maximumFractionDigits) => ({ maximumFractionDigits }))
const padded = formatter((digits) => ({
  minimumFractionDigits: digits,
  maximumFractionDigits: digits,
}))
const precise = formatter((maximumSignificantDigits) => ({ maximumSignificantDigits }))

export function significant(value: Reading, digits = 4) {
  if (!finite(value)) return absent
  const size = Math.abs(value)
  if (size && (size < 0.001 || size >= 1e6)) {
    return value
      .toExponential(digits - 1)
      .replace(/^-/, '−')
      .replace('e+', 'e')
  }
  return precise(value, digits)
}

/** Quantities with a fixed unit, including graph and model comparisons. */
export function decimal(value: Reading, places = 0, pad = false) {
  if (!finite(value)) return absent
  const size = Math.abs(value)
  if (size && (size < 10 ** -places || size >= 1e6)) return significant(value)
  return pad ? padded(value, places) : grouped(value, places)
}

export function magnitude(value: Reading, places = 2) {
  if (!finite(value)) return absent
  return (value > 0 ? '+' : '') + decimal(value, places, true)
}

const prefixes = {
  W: ['kW', 'MW', 'GW'],
  kW: ['MW', 'GW', 'TW'],
  J: ['kJ', 'MJ', 'GJ'],
  mg: ['g', 'kg', 'Mg'],
  'mg/s': ['g/s', 'kg/s', 'Mg/s'],
  kPa: ['MPa', 'GPa', 'TPa'],
  m: ['km', 'Mm', 'Gm'],
  'µlx·s': ['mlx·s', 'lx·s', 'klx·s'],
  'µcd/m²': ['mcd/m²', 'cd/m²', 'kcd/m²'],
} as const
type ScalableUnit = keyof typeof prefixes
export function canScale(unit: string): unit is ScalableUnit {
  return Object.hasOwn(prefixes, unit)
}

/** Use engineering units only for independent measurements. A group of
 * readings sharing a legend or axis should always use its labeled unit. */
export function standalone(
  value: Reading,
  unit: ScalableUnit,
  precision?: number | { significantDigits: number },
) {
  if (!finite(value)) return absent
  if (Math.abs(value) < 100_000) {
    const label =
      typeof precision === 'number'
        ? decimal(value, precision)
        : significant(value, precision?.significantDigits ?? 5)
    return label + ' ' + unit
  }
  // Round before choosing the prefix so the next decade reads 1 MW, not 1,000 kW.
  let scaled = Number(value.toPrecision(4))
  let suffix: string = unit
  for (const next of prefixes[unit]) {
    if (Math.abs(scaled) < 1000) break
    scaled /= 1000
    suffix = next
  }
  return significant(scaled) + ' ' + suffix
}

export const enhancementDetail =
  '40× display gain. Physical measurements and detection stay unchanged.'
