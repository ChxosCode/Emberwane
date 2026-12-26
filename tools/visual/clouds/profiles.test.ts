import { expect, it } from 'vitest'
import { spatialFor } from './temporal'
import { profileSettings, profileView } from './profiles'
import { initialSettings, scenes } from './scenes'
import { sampling } from '../../../src/renderer/clouds/sampling'
import { traversalFor } from '../../../src/renderer/clouds/optimization'

it('preserves the three independent treatments and defines a fourth with the same placement', () => {
  for (const key of ['smooth', 'linear', 'detail'] as const)
    expect(profileSettings[key]).toEqual(spatialFor(key))
  expect(profileSettings.balanced).toEqual({ ...profileSettings.smooth, width: 448, strength: 40 })
})

it('resolves a single optical and sampling contract independently of previous study choices', () => {
  const s = initialSettings(scenes[1]!)
  Object.assign(s, {
    profileLeft: 'balanced',
    profileRight: 'linear',
    method: 'B',
    filterLeft: 'encoded',
    filterRight: 'encoded',
    maxSamples: 96,
    spacingM: 175,
    precision: 'byte',
    profileVariant: 'integrated',
  })
  const config = profileView(s)
  expect(config.spatial?.pair).toEqual([profileSettings.balanced, profileSettings.linear])
  expect(config.reconstruction).toEqual({ filters: ['linear', 'linear'], precision: 'byte' })
  expect(config.integration).toEqual({ sources: false, variant: 'integrated', stage: 'complete' })
  expect(sampling.standard).toMatchObject({ steps: 18, group: 6, shadows: 1 })
  for (const t of config.optimization!.pair) {
    expect(t).toMatchObject({
      air: 'contrast',
      light: 'optimized',
      highlight: 'source',
      sampler: 'combined',
    })
    expect(traversalFor(config.traversal!, t)).toMatchObject({
      maxSamples: 64,
      spacingM: 350,
      hierarchy: true,
    })
  }
})

it('keeps diagnostic and probe state separate from dense and direct references', () => {
  const settings = initialSettings(scenes[1]!)
  for (const method of ['B', 'A', 'C', 'off'] as const) {
    settings.method = method
    settings.profileView = 'samples'
    expect(profileView(settings).traversal?.samplingDiagnostic).toBe(
      method === 'B' ? 'count' : 'final',
    )
    settings.profileView = 'sources'
    expect(profileView(settings).integration?.sources).toBe(method === 'B')
    settings.profileView = 'rendered'
    expect(profileView(settings).spatial?.view).toBe(method === 'B' ? 'rendered' : 'final')
  }
})

it('raises the Detail resolution alone for High 640', () => {
  const s = initialSettings(scenes[1]!)
  s.profileLeft = 'high'
  s.profileRight = 'balanced'
  const high = profileView(s)
  expect(high.spatial?.pair[0]).toEqual({ ...profileSettings.detail, width: 640 })
  expect(high.spatial?.pair[1]).toEqual(profileSettings.balanced)
  s.profileLeft = 'detail'
  expect({ ...high, spatial: undefined }).toEqual({ ...profileView(s), spatial: undefined })
})
