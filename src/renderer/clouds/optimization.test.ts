import { expect, it } from 'vitest'
import { bindTraversal } from './adaptive'
import { baseline, treatment, traversalFor } from './optimization'

it('binds hierarchy, placement and refinement independently for each side of a split', () => {
  const traversal = bindTraversal()
  const settings = {
    marchLeft: 'fixed',
    marchRight: 'distance',
    patternLeft: 'world',
    patternRight: 'direction',
    hierarchy: false,
    spacingM: 350,
    maxSamples: 64,
    samplingDiagnostic: 'count',
  } as const
  for (const [sampler, id, hierarchy] of [
    ['combined', 4, true],
    ['geometry', 4, false],
    ['adaptive', 2, false],
    ['fixed', 0, false],
  ] as const) {
    traversal.load(traversalFor(settings, { ...baseline, sampler, placement: 'midpoint' }), true)
    const u = traversal.uniforms
    expect(u.marcher.value).toBe(id)
    expect(u.useHierarchy.value).toBe(hierarchy)
    expect(u.phasePattern.value).toBe(1)
    expect(u.sampleView.value).toBe(0)
    expect(u.marchCap.value).toBe(64)
    expect(u.targetKm.value).toBeCloseTo(0.35)
    traversal.load(traversalFor(settings, baseline))
    expect(u.useHierarchy.value).toBe(true)
    expect(u.phasePattern.value).toBe(0)
  }
})

it('only requests the spatial grid for the two hybrid treatments', () => {
  for (const light of ['analytical', 'optimized', 'adaptive', 'hybrid', 'refined'] as const)
    for (const air of ['transport', 'distance', 'shared', 'incremental', 'contrast'] as const)
      expect(treatment({ ...baseline, light, air })).toEqual({
        light: ['refined', 'hybrid'].includes(light) ? 'hybrid' : 'analytical',
        air: air === 'distance' ? 'distance' : 'transport',
      })
})
