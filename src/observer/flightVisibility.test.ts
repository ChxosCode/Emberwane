import { describe, expect, it } from 'vitest'
import { chanceLabel, flightVisibility } from './flightVisibility'

describe('flight visibility labels', () => {
  const dark = { probability: 0, receivedMag: Infinity, seen: false, inField: false }

  it('distinguishes missing light, obstruction and sub-threshold contrast', () => {
    expect(flightVisibility(0, dark).reference).toBe('No light')
    expect(flightVisibility(1, dark).reference).toBe('Obscured')
    const faint = flightVisibility(1, { ...dark, receivedMag: 9, inField: true })
    expect(faint.summary).toBe('Below threshold')
    expect(faint.reference).toBe('Missed')
  })

  it('separates a weak chance if watching from the reference report', () => {
    const faint = { ...dark, receivedMag: 6, probability: 0.0036 }
    expect(flightVisibility(1, faint)).toMatchObject({
      summary: 'Chance if watching',
      chance: '0.36%',
      reference: 'Outside field',
    })
    expect(flightVisibility(1, { ...faint, inField: true, seen: true }).reference).toBe('Seen')
    expect(flightVisibility(1, { ...faint, inField: true }).reference).toBe('Missed')
  })

  it('preserves the distinction between endpoint probabilities and rounded values', () => {
    expect([0, 0.00001, 0.87733, 0.99999, 1].map(chanceLabel)).toEqual([
      '0.00%',
      '<0.01%',
      '87.73%',
      '>99.99%',
      '100.00%',
    ])
  })
})
