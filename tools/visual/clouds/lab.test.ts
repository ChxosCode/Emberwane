import { expect, it, vi } from 'vitest'
import { sampling } from '../../../src/renderer/clouds/sampling'
import { trials, withRegions, notes } from './lab'
import { summary } from './passTimer'

it('isolates one variable per diagnostic while retaining the Phase C controls', () => {
  expect(sampling.standard).toEqual({ cap: 512, steps: 18, shadows: 1, group: 6, radius: 0.73 })
  expect(trials.reference.config).toEqual({
    cap: 1280,
    steps: 80,
    shadows: 5,
    group: 1,
    radius: 0.73,
  })
  const keys = Object.keys(sampling.standard) as (keyof typeof sampling.standard)[]
  const changes = Object.values(trials)
    .slice(1)
    .map((t) => keys.filter((key) => t.config[key] !== sampling.standard[key]))
  expect(changes).toEqual([['cap'], ['steps'], ['shadows'], ['group'], ['radius']])
})

it('adds three research cases only in the lab and preserves the crossing and edit anchors', async () => {
  vi.stubGlobal('location', { search: '?phase=c5' })
  vi.resetModules()
  try {
    const { scenes, initialSettings, scenario } = await import('./scenes')
    expect(scenes.map((s) => s.id)).toEqual(Object.keys(notes))
    const field = (i: number) => initialSettings(scenes[i - 1]!).field!
    expect(field(6)).toMatchObject({ revision: 1, seed: 126 })
    expect(field(13).low.family).toBe('Stratocumulus')
    expect(field(14).high.family).toBe('Cirrostratus')
    for (const s of scenes.slice(12)) expect(scenario(s)).toEqual(scenario(scenes[1]!))
    const placed = field(15)
    expect(placed.low.coverage).toBe(0)
    expect(placed.regions).toMatchObject([{ kind: 'cloud', at: 8, deck: 'low' }])
    const scene = scenes[1]!
    const original = field(2)
    const eight = withRegions(original, scene.view, scene.startUtcMs + scene.peakMs, 8)
    expect(eight.regions).toHaveLength(8)
    expect(eight.regions[0]).toEqual(placed.regions[0])
    expect(original.regions).toHaveLength(0)
    expect(
      initialSettings(scenes[5]!, { ...initialSettings(scene), trial: 'shadows' }),
    ).toMatchObject({ field: field(6), trial: 'shadows' })
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})

it('retains GPU samples in draw order, computes medians and refuses unusable timers', () => {
  expect(summary([3, 1, 4, 2])).toEqual({ median: 2.5, p95: 4, raw: [3, 1, 4, 2] })
  expect(summary([4, 3, 12]).median).toBe(4)
  for (const raw of [[], [0], [NaN], [1, Infinity]]) expect(() => summary(raw)).toThrow()
})
