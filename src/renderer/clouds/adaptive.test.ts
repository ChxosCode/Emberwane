import { describe, expect, it } from 'vitest'
import { bindTraversal, type Traversal } from './adaptive'
import { sampling } from './sampling'

const trial: Traversal = {
  marchLeft: 'fixed',
  patternLeft: 'screen',
  marchRight: 'combined',
  patternRight: 'world',
  spacingM: 350,
  maxSamples: 64,
  hierarchy: true,
  samplingDiagnostic: 'error',
}

describe('cloud traversal settings', () => {
  it('selects the intended side and forces the identical historical reference', () => {
    const { uniforms: u, load } = bindTraversal()
    const ids = () => [u.marcher.value, u.phasePattern.value, u.sampleView.value]
    load(trial)
    expect(ids()).toEqual([0, 0, 6])
    load(trial, true)
    expect(ids()).toEqual([4, 3, 6])
    expect(u.targetKm.value).toBeCloseTo(0.35)
    load(trial, true, true)
    expect(ids()).toEqual([0, 0, 0])
    load(trial, true)
    expect(ids()).toEqual([4, 3, 6])
  })
  it('rejects invalid sampling budgets before updating uniforms', () => {
    const { uniforms: u, load } = bindTraversal()
    for (const maxSamples of [0, 17, 42.1, 97, NaN, Infinity])
      expect(() => load({ ...trial, maxSamples })).toThrow(RangeError)
    for (const spacingM of [99, 1201, NaN, Infinity])
      expect(() => load({ ...trial, spacingM })).toThrow(RangeError)
    expect(u.marchCap.value).toBe(64)
  })
  it('reserves space for each illuminated interval even at the smallest budget', () => {
    // Mirror the rounded cumulative shares in traverse.glsl, including
    // the distant 70% limit and every possible short final group.
    for (const { steps, group } of [sampling.light, sampling.standard, sampling.fine]) {
      expect(group).toBeLessThanOrEqual(6)
      for (let n = Math.floor(0.7 * steps); n <= steps; n++) {
        for (let budget = 18; budget <= 96; budget++) {
          const share = (stop: number) => Math.floor((stop * budget + Math.floor(n / 2)) / n)
          let sum = 0
          for (let i = 0; i < n; i += group) {
            const quota = share(Math.min(n, i + group)) - share(i)
            if (quota < 1) throw Error('Uncovered group')
            sum += quota
          }
          if (sum !== budget) throw Error('Inconsistent total')
        }
      }
    }
  })
})
