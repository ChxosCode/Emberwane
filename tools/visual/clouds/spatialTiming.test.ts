import { expect, it } from 'vitest'
import { aggregate, profiles, repeated, scenes, trialOrder, type Trial } from './spatialTiming'

it('holds placement, footprint and filter fixed for each independent resolution trial', () => {
  expect(profiles.control).toMatchObject({
    width: 512,
    pattern: 'screen',
    jitter: 100,
    filter: 'linear',
    footprint: 'texel',
    glow: 'source',
  })
  for (const width of [448, 384, 320] as const)
    expect(profiles[`width${width}`]).toEqual({ ...profiles.control, width })
  expect(profiles.angular384).toEqual({ ...profiles.width384, footprint: 'angular' })
  expect(profiles.linear384).toEqual({ ...profiles.angular384, pattern: 'blue', jitter: 75 })
  expect(profiles.candidate).toEqual({ ...profiles.linear384, filter: 'adaptive' })
  for (const choice of Object.values(profiles))
    expect([choice.sensitivity, choice.strength]).toEqual([50, 70])
})

it('balances the two main treatments and moves Clear without breaking their pairing', () => {
  for (const id of scenes) {
    const first = trialOrder(id, 0)
    expect(first.slice(0, 3)).toEqual(['clear', 'control', 'candidate'])
    expect(first.length).toBe(new Set(first).size)
    if (!repeated.has(id)) continue
    expect(trialOrder(id, 1)).toEqual(['candidate', 'control', 'clear'])
    expect(trialOrder(id, 2)).toEqual(['clear', 'candidate', 'control'])
    expect(trialOrder(id, 3)).toEqual(['control', 'candidate', 'clear'])
  }
  expect(trialOrder('CL33', 1, ['control', 'linear384', 'blue'])).toEqual([
    'blue',
    'linear384',
    'control',
    'clear',
  ])
  expect(trialOrder('CL24', 0)).toContain('refine')
  expect(trialOrder('CL23', 0)).toContain('luminous')
})

it('uses within-round comparisons and does not attribute the ABBA repeats to single probes', () => {
  const gpu = (trial: Trial, median: number) => ({
    trial,
    timed: { gpu: { median, p95: median + 1 } },
  })
  const rows = Array.from({ length: 4 }, (_, n) =>
    trialOrder('CL24', n).map((id) =>
      gpu(id, 100 * n + (id === 'candidate' ? 6 : id === 'control' ? 9 : id === 'clear' ? 2 : 7)),
    ),
  )
  const results = aggregate(rows)
  const candidate = results.find((r) => r.name === 'candidate')!
  expect(candidate.controlDifference).toMatchObject({
    values: [-3, -3, -3, -3],
    inconclusive: false,
  })
  expect(candidate.added?.values).toEqual([4, 4, 4, 4])
  expect(results.find((r) => r.name === 'linear384')?.controlDifference).toMatchObject({
    values: [-2],
    inconclusive: true,
  })
  expect(() => aggregate([[gpu('clear', 2), gpu('candidate', 6)]])).toThrow(/Missing matched/)
})
