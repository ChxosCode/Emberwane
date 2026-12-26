import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { resolveField } from './morphology'
import {
  cleanTemporal,
  labels,
  spatialFor,
  swapTemporal,
  temporalDiagnostic,
  temporalDisplay,
  temporalSettings,
  views,
} from './temporal'

let study: typeof import('./scenes')
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=c544b' })
  vi.resetModules()
  study = await import('./scenes')
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('compares Linear against Camera with a shared luminous sky, noise tile and ray budget', () => {
  const shot = study.scenes[23]!
  const s = study.initialSettings(shot)
  expect(s).toMatchObject({
    temporalLeft: 'linear',
    temporalRight: 'camera',
    temporalView: 'final',
    historyStrength: 65,
    historyReset: 0,
    method: 'B',
    quality: 'standard',
    maxSamples: 64,
    spacingM: 350,
    split: true,
    divide: 50,
  })
  expect(Object.keys(labels)).toEqual(['detail', 'smooth', 'linear', 'camera', 'sequence', 'wind'])
  const reference = spatialFor('linear')
  expect(reference).toMatchObject({
    width: 384,
    filter: 'linear',
    pattern: 'blue',
    jitter: 75,
    glow: 'luminous',
    footprint: 'angular',
  })
  for (const method of ['camera', 'sequence', 'wind'] as const)
    expect(spatialFor(method)).toEqual(reference)
  expect(spatialFor('detail')).toEqual({ ...reference, width: 512, footprint: 'texel' })
  expect(spatialFor('smooth')).toEqual({ ...reference, filter: 'adaptive' })
  expect(study.scenario(shot)).not.toHaveProperty('temporalLeft')
  expect(study.scenario(shot).sky).not.toHaveProperty('historyStrength')
})

it('preserves the comparison, including zero strength, while changing scenes and resetting history', () => {
  const s = study.initialSettings(study.scenes[23]!)
  s.historyStrength = 0
  s.historyReset++
  temporalDiagnostic(s, 'weight')
  swapTemporal(s)
  const next = study.initialSettings(study.scenes[30]!, s)
  expect(temporalSettings(next)).toEqual({
    temporalLeft: 'camera',
    temporalRight: 'linear',
    temporalView: 'weight',
    historyStrength: 0,
    historyReset: 1,
  })
  expect(next.sceneVisit).toBe(s.sceneVisit + 1)
  expect(next.field).not.toEqual(s.field)
})

it('distinguishes the independent direct beam from rendered transmission and restores a clean comparison', () => {
  const s = study.initialSettings(study.scenes[21]!)
  const original = structuredClone(resolveField(s, 'left'))
  for (const view of Object.keys(views) as (keyof typeof views)[]) {
    temporalDiagnostic(s, view)
    expect(s).toMatchObject({ temporalView: view, method: view === 'transmission' ? 'A' : 'B' })
    for (const method of ['off', 'C', 'A', 'B'] as const) {
      temporalDisplay(s, method)
      expect(s).toMatchObject({ method, temporalView: method === 'A' ? 'transmission' : 'final' })
    }
  }
  s.temporalRight = 'wind'
  s.historyReset = 4
  s.historyStrength = 85
  s.split = false
  s.precision = 'byte'
  s.tuning.direction = 0.45
  temporalDiagnostic(s, 'difference')
  cleanTemporal(s)
  expect(s).toMatchObject({
    ...temporalSettings(),
    historyReset: 5,
    split: true,
    precision: 'auto',
    method: 'B',
    tuning: { direction: 1 },
  })
  expect(resolveField(s, 'left')).toEqual(original)
})
