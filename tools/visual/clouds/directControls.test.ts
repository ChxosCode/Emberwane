import { afterEach, expect, it, vi } from 'vitest'
import { cloudFrame, cloudTransmission } from '../../../src/simulation/clouds/field'
import { skyRay } from './weather'
import { resolveField } from './morphology'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function direct() {
  vi.stubGlobal('location', { search: '?phase=d1' })
  vi.resetModules()
  const { scenes, initialSettings, scenario } = await import('./scenes')
  const { chooseDirect, crossingAnchor, directOpening } = await import('./directControls')
  return { scenes, initialSettings, scenario, chooseDirect, crossingAnchor, directOpening }
}

it('keeps the measured CL22 peak through direct, previous, clear and profile switches', async () => {
  const { scenes, initialSettings, crossingAnchor, chooseDirect } = await direct()
  const s = initialSettings(scenes[21]!)
  expect(s).toMatchObject({
    method: 'B',
    directMode: 'direct',
    profileLeft: 'balanced',
    profileRight: 'linear',
    split: false,
  })
  const field = resolveField(s, 'left')
  const peak = crossingAnchor(s)
  expect(peak).toBe(1734163567913.3237)
  s.split = true
  s.profileLeft = 'detail'
  chooseDirect(s, 'previous')
  expect(s).toMatchObject({ method: 'B', directMode: 'previous', split: true })
  chooseDirect(s, 'clear')
  expect(s).toMatchObject({ method: 'off', directMode: 'previous', split: true })
  chooseDirect(s, 'direct')
  expect(s).toMatchObject({ method: 'B', directMode: 'direct', split: true })
  expect(resolveField(s, 'left')).toEqual(field)
  expect(crossingAnchor(s)).toBe(peak)
  s.field = {
    ...s.field!,
    low: { ...s.field!.low, depth: 0 },
    high: { ...s.field!.high, depth: 0 },
  }
  expect(crossingAnchor(s)).toBe(1734163567991.48)
})

it('exposes the moving stellar veil, fragments and train only in D.1', async () => {
  const { scenes, initialSettings, scenario, directOpening } = await direct()
  expect(directOpening(scenes[21]!, initialSettings(scenes[21]!))).toBe(1734163567913.3237)
  expect(directOpening(scenes[1]!, initialSettings(scenes[1]!))).toBeUndefined()
  expect(scenes.length).toBe(38)
  expect(scenes.slice(-3).map((x) => x.id)).toEqual(['CL36', 'CL37', 'CL38'])
  for (const shot of scenes.slice(-3)) {
    const s = initialSettings(shot)
    expect(s.directMode).toBe('direct')
    expect(directOpening(shot, s)).toBe(shot.startUtcMs + shot.peakMs)
    expect(s.field?.regions.length).toBeGreaterThan(0)
    expect(scenario(shot).sky).not.toHaveProperty('directMode')
  }
  const stars = scenes[35]!,
    weather = resolveField(initialSettings(stars), 'left')
  function flux(ms: number) {
    const frame = cloudFrame(weather, stars.startUtcMs + ms)
    return [
      [186.46, 79.895],
      [175.11, 76.04],
    ].map(([azimuth, altitude]) =>
      cloudTransmission(frame, skyRay({ azimuth: azimuth!, altitude: altitude!, fov: 22 })),
    )
  }
  expect(flux(8000)[0]).toBeLessThan(0.5)
  expect(flux(8000)[1]).toBeGreaterThan(0.9)
  expect(flux(32000)[0]).toBeGreaterThan(0.9)
  expect(flux(32000)[1]).toBeLessThan(0.5)
  expect(scenes[36]!.view.fov).toBe(3)
  expect(scenes[37]!.peakMs - scenes[36]!.peakMs).toBeGreaterThan(59000)
})
