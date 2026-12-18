import { describe, expect, it } from 'vitest'
import { quantity, unitName } from './controlSemantics'

describe('Accessible scientific control values', () => {
  it('preserves native precision, signs, scientific notation and genuine zero', () => {
    expect(quantity(0.0223456789, 'mg')).toBe('0.0223456789 milligrams')
    expect(quantity(-1.24, 'mag')).toBe('negative 1.24 magnitudes')
    expect(quantity(0.01, 'mag', true)).toBe('positive 0.01 magnitudes')
    expect(quantity(-0, '°', true)).toBe('0 degrees')
    expect(quantity(1.23e-8, '%')).toBe('1.23 times ten to the power of negative 8 percent')
    expect(quantity(1e21, 'mg')).toBe('1 times ten to the power of 21 milligrams')
    expect(quantity(0, '%')).toBe('0 percent')
    for (const missing of [undefined, null, Infinity, NaN])
      expect(quantity(missing, 'ms')).toBe('Unavailable')
  })
  it('expands compound units, preserves multipliers and leaves identifiers unitless', () => {
    expect(quantity(1, 'm²/s')).toBe('1 square meter per second')
    expect(quantity(-1, 'm/s')).toBe('negative 1 meter per second')
    expect(quantity(2000, 'kg/m³')).toBe('2000 kilograms per cubic meter')
    expect(quantity(1, 'ms')).toBe('1 millisecond')
    expect(quantity(4, '×')).toBe('4 times')
    expect(quantity(1, '')).toBe('1')
    expect(unitName(' MJ/m²')).toBe('megajoules per square meter')
    expect(unitName('Mg')).toBe('Mg')
  })
})
