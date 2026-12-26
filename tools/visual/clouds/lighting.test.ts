import { expect, it, vi } from 'vitest'
import {
  defaultTuning,
  diagnosticView,
  display,
  lightingPair,
  lightingSettings,
  swapLighting,
} from './lighting'
import { lightingStats, reportStorage } from './lightingStats'
import { initialSettings, scenes } from './scenes'
import { resolveField } from './morphology'

const existing = { light: 'existing', air: 'existing' }
const advanced = { light: 'hybrid', air: 'transport' }

it('shares one axis and preserves the other settings on swap and return to Combined', () => {
  const s = lightingSettings()
  expect(lightingPair(s)).toEqual([existing, advanced])
  s.compare = 'illumination'
  expect(lightingPair(s)).toEqual([existing, { ...advanced, air: 'existing' }])
  swapLighting(s)
  expect(lightingPair(s)).toEqual([{ ...advanced, air: 'existing' }, existing])
  expect(s.lightingRight.air).toBe('transport')
  swapLighting(s)
  s.compare = 'atmosphere'
  expect(lightingPair(s)).toEqual([existing, { ...advanced, light: 'existing' }])
  swapLighting(s)
  expect(lightingPair(s)).toEqual([{ ...advanced, light: 'existing' }, existing])
  expect(s.lightingRight.light).toBe('hybrid')
  swapLighting(s)
  s.compare = 'combined'
  swapLighting(s)
  expect(lightingPair(s)).toEqual([advanced, existing])
})

it('uses the direct beam for Transmission, restores clouds and keeps dense sampling for diagnostics', () => {
  const s = initialSettings(scenes[1]!)
  display(s, 'C')
  diagnosticView(s, 'shadow')
  expect(s).toMatchObject({ method: 'C', diagnostic: 'shadow' })
  diagnosticView(s, 'transmission')
  expect(s).toMatchObject({ method: 'A', diagnostic: 'transmission' })
  display(s, 'off')
  expect(s.diagnostic).toBe('final')
  diagnosticView(s, 'air')
  expect(s).toMatchObject({ method: 'B', diagnostic: 'air' })
  expect(lightingPair(s)).toEqual([existing, advanced])
})

it('keeps the shared field unchanged and carries controls across scene changes', async () => {
  vi.stubGlobal('location', { search: '?phase=c53' })
  vi.resetModules()
  try {
    const study = await import('./scenes')
    const s = study.initialSettings(study.scenes[5]!)
    const before = structuredClone(resolveField(s, 'left'))
    s.compare = 'atmosphere'
    s.stepMs = 100
    s.tuning = { ...defaultTuning(), fill: 0.5 }
    s.lightingLeft = { light: 'spatial', air: 'distance' }
    swapLighting(s)
    diagnosticView(s, 'indirect')
    expect(resolveField(s, 'left')).toEqual(before)
    const next = study.initialSettings(study.scenes[21]!, s)
    expect(next).toMatchObject({
      ...lightingSettings(s),
      axis: 'sampling',
      split: true,
      divide: 50,
      stepMs: 100,
    })
    expect(resolveField(next, 'left').regions[0]?.kind).toBe('clearing')
    expect(lightingPair(next)).toEqual([
      { light: 'spatial', air: 'transport' },
      { light: 'spatial', air: 'distance' },
    ])
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})

it('reports texture precision changes even at identical memory cost and clears after disposal', () => {
  const storage = {
    atlas: 'RG16F',
    bytes: 1024,
    atlasBytes: 768,
    diffuseFormat: 'RGBA16F',
    floatSupported: true,
    targets: 1,
    diffuseBytes: 128,
    skyBytes: 64,
    densityBytes: 64,
    boundsBytes: 0,
    noiseBytes: 0,
    historyBytes: 0,
    historyStatus: [] as string[],
    historyUsed: [] as boolean[],
    dimensions: [[512, 320] as const],
    widths: [512],
  }
  reportStorage(storage)
  reportStorage({ ...storage })
  expect(lightingStats.value).toBe(storage)
  reportStorage({ ...storage, atlas: 'RGBA8' })
  expect(lightingStats.value?.atlas).toBe('RGBA8')
  reportStorage({ ...storage, atlas: 'RGBA8', diffuseFormat: 'RGBA8' })
  expect(lightingStats.value?.diffuseFormat).toBe('RGBA8')
  const split = { ...storage, targets: 2, widths: [512, 384], noiseBytes: 4096 }
  reportStorage(split)
  reportStorage({ ...split, widths: [...split.widths] })
  expect(lightingStats.value).toBe(split)
  reportStorage({ ...split, widths: [384, 512] })
  expect(lightingStats.value?.widths).toEqual([384, 512])
  const history = {
    ...split,
    historyBytes: 256,
    historyStatus: ['Independent', 'Paused'],
    historyUsed: [false, false],
  }
  reportStorage(history)
  reportStorage({
    ...history,
    historyStatus: [...history.historyStatus],
    historyUsed: [...history.historyUsed],
  })
  expect(lightingStats.value).toBe(history)
  reportStorage({ ...history, historyStatus: ['Independent', 'Reprojecting'] })
  expect(lightingStats.value?.historyStatus[1]).toBe('Reprojecting')
  reportStorage({ ...lightingStats.value!, historyUsed: [false, true] })
  expect(lightingStats.value?.historyUsed[1]).toBe(true)
  reportStorage({ ...storage, dimensions: [[320, 512]] })
  expect(lightingStats.value?.dimensions).toEqual([[320, 512]])
  reportStorage(undefined)
  expect(lightingStats.value).toBeUndefined()
})
