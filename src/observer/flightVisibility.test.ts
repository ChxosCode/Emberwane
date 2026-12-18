import { describe, expect, it } from 'vitest'
import { chanceLabel, flightVisibility } from './flightVisibility'

describe('flight visibility labels', () => {
  const dark = {
    probability: 0,
    referenceProbability: 0,
    receivedMag: Infinity,
    seen: false,
    inField: false,
  }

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
      summary: 'Watching best path',
      chance: '0.36%',
      reference: 'Outside field',
    })
    expect(
      flightVisibility(1, { ...faint, inField: true, referenceProbability: 0.0036, seen: true })
        .reference,
    ).toBe('Seen')
    expect(flightVisibility(1, { ...faint, inField: true }).reference).toBe('Missed')
  })

  it('keeps best-path probability separate from the simulated field and draw', () => {
    const flight = {
      ...dark,
      probability: 1,
      receivedMag: -1.78,
      inField: true,
      referenceProbability: 0.018131,
    }
    expect(flightVisibility(1, flight)).toMatchObject({
      chance: '100.00%',
      fieldChance: '1.81%',
      compactField: '1.81%',
      reference: 'Missed',
    })
    expect(flightVisibility(1, { ...flight, referenceProbability: 1, seen: true })).toMatchObject({
      chance: '100.00%',
      compactField: '100%',
      reference: 'Seen',
    })
  })

  it('rounds only ordinary compact values and preserves small and large chances', () => {
    expect(
      [0, 0.00001, 0.0181, 0.1, 0.8293, 0.9, 0.9441, 0.99999, 1].map((p) => chanceLabel(p, true)),
    ).toEqual(['0%', '<0.01%', '1.81%', '10%', '83%', '90%', '94.41%', '>99.99%', '100%'])
  })

  it('preserves the distinction between endpoint probabilities and rounded values', () => {
    expect([0, 0.00001, 0.87733, 0.99999, 1].map((p) => chanceLabel(p))).toEqual([
      '0.00%',
      '<0.01%',
      '87.73%',
      '>99.99%',
      '100.00%',
    ])
  })
})
