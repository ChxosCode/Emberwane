import { afterEach, expect, it, vi } from 'vitest'
import { active } from '../../../src/simulation/clouds/weather'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function setup() {
  vi.stubGlobal('location', { search: '?phase=d2' })
  vi.resetModules()
  const { scenes, initialSettings, scenario } = await import('./scenes')
  const { chooseTreatment, interactionField } = await import('./interaction')
  const { configure, withRightCandidate } = await import('./bridge')
  const bridge = await import('./bridge')
  return {
    scenes,
    initialSettings,
    scenario,
    chooseTreatment,
    interactionField,
    configure,
    withRightCandidate,
    bridge,
  }
}

it('keeps the selected weather parked across a clear sky and synchronous second render', async () => {
  const {
    scenes,
    initialSettings,
    chooseTreatment,
    interactionField,
    configure,
    withRightCandidate,
    bridge,
  } = await setup()
  const s = initialSettings(scenes[0]!)
  expect(s).toMatchObject({
    treatment: 'integrated',
    treatmentOther: 'direct',
    profileLeft: 'balanced',
    art: 'evolved',
  })
  const original = interactionField(s)!
  expect(original.artistic).toBe('evolved')
  expect(active(original, 'high')).toBe(false)
  chooseTreatment(s, 'clear')
  expect(interactionField(s)).toBeNull()
  chooseTreatment(s, 'integrated')
  chooseTreatment(s, 'clear', true)
  s.artSplit = true
  configure(scenes[0]!.startUtcMs, s, 180, scenes[0]!.id)
  const left = bridge.current
  expect(() =>
    withRightCandidate(() => {
      expect(interactionField(bridge.current!.settings)).toBeNull()
      throw Error('Draw interrupted')
    }),
  ).toThrow('Draw interrupted')
  expect(bridge.current).toBe(left)
  expect(interactionField(s)).toEqual(original)
  chooseTreatment(s, 'direct')
  expect(interactionField(s)).toEqual(original)
})

it('uses matched city and rural cases, ordinary Thermal playback and an independent opening', async () => {
  const { scenes, initialSettings, scenario } = await setup()
  const shot = (id: string) => scenes.find((s) => s.id === id)!
  expect(scenes[0]?.id).toBe('CL44')
  const city = shot('CL47'),
    rural = shot('CL48')
  expect(initialSettings(city).field).toEqual(initialSettings(rural).field)
  expect(scenario(city).sky.conditions.skyMag).toBe(17)
  expect(scenario(rural).sky.conditions.skyMag).toBe(22)
  const generated = scenario(shot('CL52'))
  expect(generated.presentation.flights).toBe(true)
  expect(generated.sky.model).toBe('thermal')
  expect(generated.meteors?.length ?? 0).toBe(0)
  for (const s of scenes.slice(0, 9)) {
    const sky = scenario(s)
    expect(sky.sky).not.toHaveProperty('weather')
    expect(active(initialSettings(s).field!, 'high')).toBe(false)
  }
})
