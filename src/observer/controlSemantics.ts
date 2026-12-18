// Controls pass the displayed physical quantity, never the position on a scaled track.
const units = {
  mg: 'milligrams',
  'kg/m³': 'kilograms per cubic meter',
  'km/s': 'kilometers per second',
  'MJ/kg': 'megajoules per kilogram',
  'kg/MJ': 'kilograms per megajoule',
  'MJ/m²': 'megajoules per square meter',
  'm/s': 'meters per second',
  'm²/s': 'square meters per second',
  'km/s²': 'kilometers per second squared',
  'mg/m³': 'milligrams per cubic meter',
  'mg/s': 'milligrams per second',
  'g/s': 'grams per second',
  'kg/s': 'kilograms per second',
  'mag/arcsec²': 'magnitudes per square arcsecond',
  'mag/airmass': 'magnitudes per airmass',
  '°/s': 'degrees per second',
  'µlx·s': 'microlux seconds',
  'µcd/m²': 'microcandelas per square meter',
  µlx: 'microlux',
  W: 'watts',
  kW: 'kilowatts',
  MW: 'megawatts',
  GW: 'gigawatts',
  TW: 'terawatts',
  mm: 'millimeters',
  g: 'grams',
  kg: 'kilograms',
  kPa: 'kilopascals',
  K: 'kelvin',
  km: 'kilometers',
  m: 'meters',
  µm: 'micrometers',
  nm: 'nanometers',
  ms: 'milliseconds',
  s: 'seconds',
  px: 'pixels',
  mag: 'magnitudes',
  '°': 'degrees',
  '%': 'percent',
  '×': 'times',
  '': '',
} as const

type Unit = keyof typeof units
export type ControlUnit = Unit | ` ${Unit}`

export function unitName(unit: string): string {
  const key = unit.trim()
  return Object.hasOwn(units, key) ? units[key as Unit] : key
}

export function quantity(value: number | null | undefined, unit: ControlUnit, signed = false) {
  if (value == null || !Number.isFinite(value)) return 'Unavailable'
  const sign = value < 0 ? 'negative ' : signed && value > 0 ? 'positive ' : ''
  const [digits, exponent] = String(Math.abs(value)).split('e')
  const power = exponent
    ? ' times ten to the power of ' + exponent.replace(/^-/, 'negative ').replace(/^\+/, '')
    : ''
  const name = unitName(unit)
  const suffix = Math.abs(value) === 1 && unit !== '×' ? name.replace(/s( per |$)/, '$1') : name
  return sign + digits + power + (suffix ? ' ' + suffix : '')
}
