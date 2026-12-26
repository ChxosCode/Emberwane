import { expect, it, vi } from 'vitest'
import { resolveField } from './morphology'
import {
  chooseFilter,
  filterDetail,
  reconstructionSettings,
  swapReconstruction,
} from './reconstruction'

it('keeps a matched pair when switching one side or changing the solo filter', () => {
  const settings = reconstructionSettings()
  expect(settings).toEqual({ filterLeft: 'encoded', filterRight: 'linear', precision: 'auto' })
  settings.precision = 'byte'
  chooseFilter(settings, 'filterLeft', 'linear')
  expect(settings).toMatchObject({ filterLeft: 'linear', filterRight: 'encoded' })
  chooseFilter(settings, 'filterRight', 'encoded')
  expect(settings.filterLeft).toBe('linear')
  swapReconstruction(settings)
  expect(settings).toEqual({ filterLeft: 'encoded', filterRight: 'linear', precision: 'byte' })
})

it('describes how linear reconstruction uses the active buffer', () => {
  expect(filterDetail('linear', true)).toBe('Direct')
  expect(filterDetail('linear', false)).toBe('Decode first')
  expect(filterDetail('encoded', true)).toBe('Blend first')
  expect(filterDetail('encoded', false)).toBe('Blend first')
})

it('isolates reconstruction from cloud density and carries the shared controls across scenes', async () => {
  vi.stubGlobal('location', { search: '?phase=c541' })
  vi.resetModules()
  try {
    const { initialSettings, scenes } = await import('./scenes')
    expect(scenes).toHaveLength(30)
    const s = initialSettings(scenes[1]!)
    expect(s).toMatchObject({
      ...reconstructionSettings(),
      axis: 'sampling',
      left: 'specialized',
      split: true,
      divide: 50,
      quality: 'standard',
      method: 'B',
      diagnostic: 'final',
      lightingLeft: { light: 'analytical', air: 'transport' },
    })
    const before = structuredClone(resolveField(s, 'left'))
    s.precision = 'byte'
    swapReconstruction(s)
    s.lightingLeft = { light: 'hybrid', air: 'distance' }
    expect(resolveField(s, 'left')).toEqual(before)
    const next = initialSettings(scenes[21]!, s)
    expect(next).toMatchObject({
      filterLeft: 'linear',
      filterRight: 'encoded',
      precision: 'byte',
      lightingLeft: { light: 'hybrid', air: 'distance' },
    })
    expect(resolveField(next, 'left').regions[0]?.kind).toBe('clearing')
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})
