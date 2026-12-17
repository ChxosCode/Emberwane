import { describe, expect, it } from 'vitest'
import { flights, observer, site } from '../simulation/illumination/examples'
import { defaultConditions } from '../simulation/visibility/environment'
import { environmentAtPeak } from '../simulation/visibility/sightings'
import { metricMass } from './breakup'
import { decimal, magnitude, significant, standalone } from './measurements'
import { formatMetric, metricValue, tickLabel } from './plot'
import { signed } from './recoveryPlot'

describe('Scientific readouts', () => {
  it('keeps ordinary units, thousands separators and measurement precision', () => {
    expect(standalone(1480.3, 'W', 0)).toBe('1,480 W')
    expect(standalone(10046, 'W', 0)).toBe('10,046 W')
    expect(standalone(110.734, 'mg', 2)).toBe('110.73 mg')
    expect(decimal(35.21899, 3, true)).toBe('35.219')
    expect(decimal(35.2, 3, true)).toBe('35.200')
    expect(significant(8727.8)).toBe('8,728')
    expect(standalone(221.77, 'µlx·s', { significantDigits: 4 })).toBe('221.8 µlx·s')
    expect(standalone(0, 'W')).toBe('0 W')
  })

  it('chooses engineering prefixes starting at six integer digits', () => {
    expect(standalone(99999, 'W')).toBe('99,999 W')
    expect(standalone(100000, 'W')).toBe('100 kW')
    expect(standalone(999999, 'W')).toBe('1 MW')
    expect(standalone(11438000, 'W')).toBe('11.44 MW')
    expect(standalone(11438000, 'kW')).toBe('11.44 GW')
    expect(standalone(100000, 'mg')).toBe('100 g')
    expect(standalone(1000000, 'mg')).toBe('1 kg')
    expect(standalone(1000000, 'µlx·s')).toBe('1 lx·s')
    expect(metricMass(1)).toBe('1 kg')
    expect(metricMass(4.169e-8)).toBe('41.69 µg')
  })

  it('preserves astronomical signs and never rounds faint signals to zero', () => {
    expect(magnitude(-9.4775)).toBe('−9.48')
    expect(magnitude(6.159)).toBe('+6.16')
    expect(magnitude(-0)).toBe('0.00')
    expect(signed(0.06415)).toBe('+0.064')
    expect(signed(-0.0519)).toBe('−0.052')
    expect(tickLabel(-2)).toBe('−2')
    expect(standalone(1e-10, 'mg', 2)).toBe('1.000e-10 mg')
    expect(standalone(0.24, 'W', 0)).toBe('0.24 W')
    expect(standalone(null, 'W')).toBe('—')
    expect(decimal(undefined)).toBe('—')
    expect(magnitude(Infinity)).toBe('—')
    expect(significant(NaN)).toBe('—')
  })

  it('keeps the 1 kg fireball comparison and graph in watts at the same instant', () => {
    const env = environmentAtPeak(flights.trial, site, defaultConditions)
    const terrain = { width: 1, height: 1, alpha: new Uint8Array(1) }
    const sample = flights.trial.sample(flights.trial.peakMs)!
    const args = [sample, observer, env, terrain] as const
    const watts = sample.opticalW
    expect(formatMetric('power', ...args)).toBe('1.144e7 W')
    expect(formatMetric('power', ...args, 'standalone')).toBe('11.44 MW')
    expect(metricValue('power', sample, observer, 0.2, terrain)).toBe(watts)
  })
})
