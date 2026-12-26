import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { spatialViews } from '../../../src/renderer/clouds/spatial'
import { resolveField } from './morphology'
import {
  candidate,
  cameraPose,
  cleanSpatial,
  control,
  spatialDiagnostic,
  spatialDisplay,
  spatialPair,
  spatialSettings,
  swapSpatial,
  views,
} from './spatial'

let scenes: typeof import('./scenes')
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=c544a' })
  vi.resetModules()
  scenes = await import('./scenes')
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('opens with Configuration B at 512 px opposite 384 px, sharing the scene and density budget', () => {
  const s = scenes.initialSettings(scenes.scenes[1]!)
  expect(s).toMatchObject({
    spatialMode: 'combined',
    spatialView: 'final',
    quality: 'standard',
    method: 'B',
    split: true,
    maxSamples: 64,
    spacingM: 350,
    filterLeft: 'linear',
    filterRight: 'linear',
  })
  expect(spatialPair(s)).toEqual([
    {
      pattern: 'screen',
      jitter: 100,
      filter: 'linear',
      width: 512,
      footprint: 'texel',
      strength: 70,
      sensitivity: 50,
      glow: 'source',
    },
    {
      pattern: 'blue',
      jitter: 75,
      filter: 'adaptive',
      width: 384,
      footprint: 'angular',
      strength: 70,
      sensitivity: 50,
      glow: 'source',
    },
  ])
  s.spatialMode = 'glow'
  s.spatialRight.glow = 'luminous'
  spatialDiagnostic(s, 'saturation')
  const next = scenes.initialSettings(scenes.scenes[22]!, s)
  expect(next).toMatchObject(spatialSettings(s))
  expect(next.spatialRight).not.toBe(s.spatialRight)
  expect(next.field).not.toEqual(s.field)
  expect(scenes.scenario(scenes.scenes[22]!)).not.toHaveProperty('spatialLeft')
})

it.each([
  ['placement', { pattern: 'direction', jitter: 25 }],
  ['resolution', { width: 320 }],
  ['reconstruction', { filter: 'refine', strength: 90, sensitivity: 30, footprint: 'angular' }],
  ['glow', { glow: 'radiant' }],
] as const)('isolates %s controls, swapping only the compared fields', (mode, patch) => {
  const s = spatialSettings()
  const right = {
    pattern: 'direction',
    jitter: 25,
    width: 320,
    filter: 'refine',
    strength: 90,
    sensitivity: 30,
    footprint: 'angular',
    glow: 'radiant',
  } as const
  s.spatialRight = right
  s.spatialMode = mode
  const expected = { ...control, ...patch }
  expect(spatialPair(s)).toEqual([control, expected])
  swapSpatial(s)
  expect(spatialPair(s)).toEqual([expected, control])
  swapSpatial(s)
  s.spatialMode = 'combined'
  expect(spatialPair(s)).toEqual([control, right])
  swapSpatial(s)
  expect(spatialPair(s)).toEqual([right, control])
})

it('separates the direct beam, dense reference and diagnostics from the rendered comparison', () => {
  const s = scenes.initialSettings(scenes.scenes[3]!)
  expect(Object.keys(views).sort()).toEqual(Object.keys(spatialViews).sort())
  for (const view of Object.keys(views) as (keyof typeof views)[]) {
    spatialDiagnostic(s, view)
    expect(s).toMatchObject({
      method: view === 'transmission' ? 'A' : 'B',
      spatialView: view,
      diagnostic: view === 'transmission' ? 'transmission' : 'final',
      samplingDiagnostic: 'final',
    })
    for (const method of ['off', 'C', 'A', 'B'] as const) {
      spatialDisplay(s, method)
      expect(s).toMatchObject({ method, spatialView: method === 'A' ? 'transmission' : 'final' })
    }
  }
  expect(spatialPair(s)).toEqual([control, candidate])
})

it('restores display defaults without editing the weather, structure or clock step', () => {
  const s = scenes.initialSettings(scenes.scenes[22]!)
  s.field = { ...s.field!, seed: 5 }
  s.left = 'sculpted'
  s.isolation = 'low'
  s.stepMs = 100
  const sky = structuredClone(resolveField(s, 'left'))
  s.spatialLeft = { ...candidate, pattern: 'direction' }
  s.spatialMode = 'placement'
  s.tuning.direction = 0.75
  s.precision = 'byte'
  s.split = false
  s.divide = 37
  spatialDiagnostic(s, 'error')
  cleanSpatial(s)
  expect(s).toMatchObject({
    ...spatialSettings(),
    method: 'B',
    precision: 'auto',
    split: true,
    divide: 50,
    tuning: { direction: 1 },
    stepMs: 100,
  })
  expect(resolveField(s, 'left')).toEqual(sky)
})

it('normalizes camera increments across zoom, reverses exactly and wraps the sky', () => {
  for (const fov of [9, 56, 70]) {
    const view = { azimuth: 140, altitude: 23, fov }
    const rad = Math.PI / 180
    const focal = 160 / Math.tan(fov * rad * 0.5)
    for (const step of [0.25, 0.5, 1]) {
      const next = cameraPose(view, 'pan', 1, step, 320)
      expect(
        (next.azimuth - view.azimuth) * rad * Math.cos(view.altitude * rad) * focal,
      ).toBeCloseTo(step, 4)
      const vertical = cameraPose(view, 'vertical', 1, step, 320)
      expect(vertical.azimuth).toBe(view.azimuth)
      expect((vertical.altitude - view.altitude) * rad * focal).toBeCloseTo(step, 4)
    }
    expect(cameraPose(view, 'diagonal', 5, 1, 320)).toEqual(
      cameraPose(view, 'diagonal', 11, 1, 320),
    )
    expect(cameraPose(view, 'diagonal', 16, 1, 320)).toEqual(view)
    expect(cameraPose(view, 'zoom', 16, 1, 320).fov).toBe(fov * 0.5)
    expect([0, 8, 16].map((i) => cameraPose(view, 'seam', i, 1, 320).azimuth)).toEqual([356, 0, 4])
    expect(cameraPose(view, 'zenith', 16, 1, 320)).toEqual({ ...view, altitude: 90 })
  }
})
