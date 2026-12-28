import { MS_PER_DAY } from '../../../src/astronomy/time'

export const measurements = {
  magnitude: 'Coma magnitude',
  scatteringMag: 'Scattering Δ',
  dustActivity: 'Dust activity',
  gasActivity: 'Gas activity',
  comaDiameterDeg: 'Coma diameter',
  dustLengthDeg: 'Dust extent',
  plasmaLengthDeg: 'Plasma extent',
  rAu: 'Sun distance',
  deltaAu: 'Earth distance',
  phaseDeg: 'Phase angle',
}

export type Measurement = keyof typeof measurements

export function graphDates(start: number, end: number, records: readonly number[]) {
  const knots = new Set([end])
  for (let time = start; time < end; time += MS_PER_DAY / 4) knots.add(time)
  for (const t of records) if (t >= start && t <= end) knots.add(t)
  return [...knots].sort((a, b) => a - b)
}

const magnitudeScale = (key: Measurement) => key === 'magnitude' || key === 'scatteringMag'
const relative = (key: Measurement) => key === 'gasActivity' || key === 'dustActivity'

export function visualMagnitude(value: number) {
  return (
    value
      .toFixed(1)
      .replace(/^-0\.0$/, '0.0')
      .replace('-', '−') + ' mag'
  )
}

export function graphValue(key: Measurement, value: number) {
  if (relative(key)) return (100 * value).toFixed(1) + '%'
  if (key === 'magnitude') return '≈' + visualMagnitude(value)
  if (key === 'scatteringMag')
    return (value.toFixed(2) === '-0.00' ? '0.00' : value.toFixed(2)).replace('-', '−') + ' mag'
  if (key === 'rAu' || key === 'deltaAu') return value.toFixed(3) + ' au'
  return value.toFixed(key === 'comaDiameterDeg' ? 3 : 2) + '°'
}

// Place brighter (more negative) magnitudes at the top. Activity always
// shows its entire relative range. Include the observed values in the bounds.
export function graphScale(key: Measurement, values: readonly number[]) {
  const lo = relative(key)
    ? 0
    : key === 'scatteringMag'
      ? Math.min(-1, ...values)
      : Math.min(...values)
  const hi = relative(key)
    ? 1
    : key === 'scatteringMag'
      ? Math.max(0, ...values)
      : Math.max(...values)
  const step = Math.max((hi - lo) / 2, 0.005)
  const spacing = 10 ** (Math.floor(Math.log10(step)) - 1)
  const low = Math.floor(lo / spacing) * spacing
  const high = Math.ceil((hi === lo ? hi + 2 * step : hi) / spacing) * spacing
  const decimals = Math.max(0, Math.ceil(-Math.log10(spacing)))
  const y = (v: number) =>
    magnitudeScale(key) ? (v - low) / (high - low) : (high - v) / (high - low)
  const axis = [low, (low + high) / 2, high].map((v) => ({
    fraction: y(v),
    label: relative(key) ? Math.round(v * 100) + '%' : v.toFixed(decimals).replace('-', '−'),
  }))
  return { y, axis }
}

export function graphOffset(duration: number, fraction: number) {
  return Math.max(0, Math.min(duration, Math.round((fraction * duration) / 1000) * 1000))
}
