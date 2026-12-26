import { expect, it } from 'vitest'
import { aggregate, profiles, repeated, scenes, trialOrder, type Trial } from './optimizationTiming'

it('isolates lighting, air, highlight, geometry and placement trials at the approved control', () => {
  expect(profiles.control).toEqual({
    light: 'analytical',
    air: 'transport',
    highlight: 'existing',
    sampler: 'combined',
    placement: 'screen',
  })
  for (const [key, settings] of Object.entries(profiles)) {
    const changed = Object.keys(settings).filter(
      (k) =>
        settings[k as keyof typeof settings] !==
        profiles.control[k as keyof typeof profiles.control],
    )
    expect(changed.length, key).toBe(
      key === 'control' ? 0 : key === 'candidate' ? 3 : key === 'optimizedShared' ? 2 : 1,
    )
  }
})

it('balances targeted scenes and keeps a paired Clear and control in every run', () => {
  for (const id of scenes) {
    const first = trialOrder(id, 0)
    expect(first.slice(0, 3)).toEqual(['clear', 'control', 'candidate'])
    expect(new Set(first).size).toBe(first.length)
    if (repeated.has(id)) {
      const second = trialOrder(id, 1)
      expect(second).toEqual(trialOrder(id, 2).reverse())
      expect(second.slice(-3)).toEqual(['candidate', 'control', 'clear'])
      expect(first).toEqual(expect.arrayContaining(second))
    }
  }
  expect(trialOrder('CL03', 1, undefined, true)).toEqual(trialOrder('CL03', 0).reverse())
  expect(trialOrder('CL32', 1, ['control', 'midpoint'])).toEqual(['midpoint', 'control', 'clear'])
})

it('compares within rounds, flags sparse trials and omits unavailable GPU results', () => {
  const gpu = (trial: Trial, median: number) => ({
    trial,
    timed: { gpu: { median, p95: 2 * median } },
  })
  const comparisons = aggregate([
    [gpu('clear', 2), gpu('control', 9), gpu('candidate', 6), gpu('source', 5)],
    [gpu('candidate', 8), gpu('control', 10), gpu('clear', 3)],
    [gpu('clear', 1), gpu('control', 8), gpu('candidate', 5)],
  ])
  expect(comparisons[1]).toMatchObject({
    name: 'candidate',
    added: { values: [4, 5, 4] },
    p95Difference: { values: [8, 10, 8] },
    controlDifference: { values: [-3, -2, -3], median: -3, inconclusive: false },
  })
  expect(comparisons[2]?.added).toMatchObject({ values: [3], inconclusive: true })
  expect(
    aggregate([
      [
        { trial: 'clear', timed: null },
        { trial: 'control', timed: null },
      ],
    ])[0]?.added,
  ).toBeNull()
  expect(() => aggregate([[gpu('clear', 2), gpu('candidate', 3)]])).toThrow(/control/)
})
