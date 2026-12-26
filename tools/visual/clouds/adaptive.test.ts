import { beforeAll, afterAll, expect, it, vi } from 'vitest'
import {
  cloudFrame,
  interval,
  opticalDepth,
  cloudTransmission,
} from '../../../src/simulation/clouds/field'
import { skyRay } from './weather'
import { resolveField } from './morphology'
import { adaptiveSettings, showDiagnostic, showDisplay, swapSampling } from './adaptive'

let study: typeof import('./scenes')
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=c542' })
  vi.resetModules()
  study = await import('./scenes')
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})
function scene(id: string) {
  const shot = study.scenes.find((s) => s.id === id)!
  const settings = study.initialSettings(shot)
  const weather = resolveField(settings, 'left')
  const ray = skyRay(shot.view)
  const frame = (offset = 0) => cloudFrame(weather, shot.startUtcMs + shot.peakMs + offset)
  return { shot, settings, weather, ray, frame }
}
it('uses Linear on both sides and preserves patterns with their samplers', () => {
  const { settings: s, weather } = scene('CL02')
  expect(s).toMatchObject({
    ...adaptiveSettings(),
    split: true,
    axis: 'sampling',
    filterLeft: 'linear',
    filterRight: 'linear',
    left: 'specialized',
    lightingLeft: { light: 'analytical', air: 'transport' },
    quality: 'standard',
  })
  s.patternLeft = 'direction'
  s.patternRight = 'world'
  s.maxSamples = 18
  s.spacingM = 100
  s.hierarchy = false
  s.quality = 'fine'
  swapSampling(s)
  expect(s).toMatchObject({
    marchLeft: 'combined',
    patternLeft: 'world',
    marchRight: 'fixed',
    patternRight: 'direction',
  })
  expect(resolveField(s, 'left')).toEqual(weather)
  const next = study.initialSettings(scene('CL25').shot, s)
  expect(next).toMatchObject({
    ...adaptiveSettings(s),
    quality: 'fine',
    maxSamples: 18,
    spacingM: 100,
    hierarchy: false,
    filterLeft: 'linear',
    filterRight: 'linear',
  })
})
it('makes the direct beam, lighting and sampler views mutually exclusive', () => {
  const { settings: s } = scene('CL22')
  for (const method of ['B', 'C', 'A', 'off'] as const) {
    s.diagnostic = 'air'
    showDiagnostic(s, 'error')
    expect(s).toMatchObject({ method: 'B', diagnostic: 'final', samplingDiagnostic: 'error' })
    showDisplay(s, method)
    expect(s).toMatchObject({
      method,
      diagnostic: method === 'A' ? 'transmission' : 'final',
      samplingDiagnostic: 'final',
    })
  }
})
it('adds five repeatable stress cases without adding weather to saved scenarios', () => {
  expect(study.scenes).toHaveLength(35)
  for (const shot of study.scenes.slice(30)) {
    expect(study.scenario(shot).sky).not.toHaveProperty('weather')
    expect(study.initialSettings(shot)).toEqual(study.initialSettings(shot))
  }
  const grazing = scene('CL31')
  const { start, end } = interval(grazing.frame().low, grazing.ray.y)
  expect(end - start).toBeGreaterThan(18)
  const sparse = scene('CL32')
  const frame = sparse.frame()
  const beams = Array.from({ length: 41 }, (_, i) =>
    cloudTransmission(frame, skyRay(sparse.shot.view, (i - 20) / 20, 0, 1.6), Infinity, 320),
  )
  expect(Math.max(...beams)).toBeGreaterThan(0.99)
  expect(Math.min(...beams)).toBeLessThan(0.1)
  const extremes = scene('CL35')
  expect(extremes.weather.low).toMatchObject({ base: 0.3, thickness: 3, depth: 24 })
  expect(extremes.weather.high).toMatchObject({ base: 12, thickness: 0.2, depth: 0.2 })
})
it('keeps the isolated wisp in a zero-coverage layer and the drifting opening in overcast', () => {
  const wisp = scene('CL33')
  expect(wisp.weather.low.coverage).toBe(0)
  expect(wisp.frame().low.enabled).toBe(true)
  expect(opticalDepth(wisp.frame().low, wisp.ray, Infinity, 2560)).toBeGreaterThan(1)
  expect(opticalDepth(wisp.frame().low, skyRay(wisp.shot.view, 0.8, 0, 1.6), Infinity, 2560)).toBe(
    0,
  )
  const gap = scene('CL34')
  expect(gap.weather.low.coverage).toBe(100)
  expect(opticalDepth(gap.frame().low, gap.ray, Infinity, 2560)).toBe(0)
  expect(opticalDepth(gap.frame(-8000).low, gap.ray, Infinity, 2560)).toBeGreaterThan(10)
  expect(opticalDepth(gap.frame(8000).low, gap.ray, Infinity, 2560)).toBeGreaterThan(10)
})
