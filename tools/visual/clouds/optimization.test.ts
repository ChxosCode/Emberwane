import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { optViews } from '../../../src/renderer/clouds/optimization'
import { resolveField } from './morphology'
import {
  candidate,
  cleanComparison,
  control,
  optimizationDiagnostic,
  optimizationDisplay,
  optimizationPair,
  optimizationSettings,
  swapOptimization,
  views,
} from './optimization'

let study: typeof import('./scenes')
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=c543' })
  vi.resetModules()
  study = await import('./scenes')
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('opens a matched pair with the adopted sampling and retains private display choices across shots', () => {
  const s = study.initialSettings(study.scenes[22]!)
  expect(s).toMatchObject({
    optMode: 'combined',
    optView: 'final',
    method: 'B',
    split: true,
    quality: 'standard',
    filterLeft: 'linear',
    filterRight: 'linear',
    maxSamples: 64,
    spacingM: 350,
    left: 'specialized',
  })
  expect(optimizationPair(s)).toEqual([
    {
      light: 'analytical',
      air: 'transport',
      highlight: 'existing',
      sampler: 'combined',
      placement: 'screen',
    },
    {
      light: 'optimized',
      air: 'contrast',
      highlight: 'source',
      sampler: 'combined',
      placement: 'screen',
    },
  ])
  s.optMode = 'sampling'
  s.optRight = { ...s.optRight, placement: 'midpoint' }
  optimizationDiagnostic(s, 'saturation')
  const next = study.initialSettings(study.scenes[26]!, s)
  expect(next).toMatchObject(optimizationSettings(s))
  expect(next.optRight).not.toBe(s.optRight)
  expect(next.field).not.toEqual(s.field)
  expect(study.scenario(study.scenes[22]!)).not.toHaveProperty('optLeft')
})

it.each([
  ['illumination', { light: 'refined' }],
  ['atmosphere', { air: 'incremental' }],
  ['highlights', { highlight: 'shoulder' }],
  ['sampling', { sampler: 'geometry', placement: 'midpoint' }],
] as const)('isolates %s and swaps only the visible axis', (mode, patch) => {
  const s = optimizationSettings()
  const right = {
    light: 'refined',
    air: 'incremental',
    highlight: 'shoulder',
    sampler: 'geometry',
    placement: 'midpoint',
  } as const
  s.optRight = right
  s.optMode = mode
  const expected = { ...control, ...patch }
  expect(optimizationPair(s)).toEqual([control, expected])
  swapOptimization(s)
  expect(optimizationPair(s)).toEqual([expected, control])
  swapOptimization(s)
  s.optMode = 'combined'
  expect(optimizationPair(s)).toEqual([control, right])
  swapOptimization(s)
  expect(optimizationPair(s)).toEqual([right, control])
})

it('keeps each diagnostic exclusive of clear, dense reference and independent transmission', () => {
  const s = study.initialSettings(study.scenes[5]!)
  expect(Object.keys(views).sort()).toEqual(Object.keys(optViews).sort())
  for (const view of Object.keys(views) as (keyof typeof views)[]) {
    optimizationDiagnostic(s, view)
    expect(s).toMatchObject({
      optView: view,
      method: view === 'transmission' ? 'A' : 'B',
      samplingDiagnostic: 'final',
    })
    for (const method of ['off', 'C', 'A', 'B'] as const) {
      optimizationDisplay(s, method)
      expect(s).toMatchObject({ method, optView: method === 'A' ? 'transmission' : 'final' })
    }
  }
})

it('restores a clean comparison without altering the edited sky or private study controls', () => {
  const s = study.initialSettings(study.scenes[21]!)
  s.field = { ...s.field!, seed: 3 }
  s.left = 'sculpted'
  s.isolation = 'low'
  s.stepMs = 100
  const sky = structuredClone(resolveField(s, 'left'))
  s.optLeft = { ...candidate, light: 'refined' }
  s.optMode = 'sampling'
  s.precision = 'byte'
  s.quality = 'fine'
  s.maxSamples = 32
  s.spacingM = 100
  s.tuning.fill = 0.2
  s.split = false
  s.divide = 64
  optimizationDiagnostic(s, 'transmission')
  cleanComparison(s)
  expect(s).toMatchObject({
    ...optimizationSettings(),
    method: 'B',
    quality: 'standard',
    precision: 'auto',
    maxSamples: 64,
    spacingM: 350,
    split: true,
    divide: 50,
    tuning: { fill: 1 },
    stepMs: 100,
  })
  expect(resolveField(s, 'left')).toEqual(sky)
})
