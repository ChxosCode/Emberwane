import { afterEach, expect, it, vi } from 'vitest'
import { observeAt } from '../../../src/astronomy/observation'
import { maskFixture } from '../../../src/landscapes/maskFixture'
import { obstructionFor } from '../../../src/landscapes/obstruction'
import { createCloudLighting } from '../../../src/simulation/clouds/environment'
import { active } from '../../../src/simulation/clouds/weather'
import { environment } from '../../../src/simulation/visibility/environment'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function setup() {
  vi.stubGlobal('location', { search: '?phase=d2' })
  vi.resetModules()
  const { scenes, initialSettings, scenario, site } = await import('./scenes')
  const { chooseTreatment, interactionField } = await import('./interaction')
  const { configure, withRightCandidate } = await import('./bridge')
  const bridge = await import('./bridge')
  return {
    scenes,
    initialSettings,
    scenario,
    site,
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

it('only dims direct light available above each landscape, retaining the sky and diffuse response', async () => {
  const { scenes, initialSettings, interactionField, scenario, site } = await setup()
  const prairie = obstructionFor(maskFixture('open-prairie'))
  const valley = obstructionFor(maskFixture('mountain-valley'))
  const sample = createCloudLighting()
  for (const [id, originalId, source] of [
    ['CL53', 'CL44', 'moon'],
    ['CL54', 'CL45', 'sun'],
  ] as const) {
    const scene = scenes.find((s) => s.id === id)!
    const original = scenes.find((s) => s.id === originalId)!
    const weather = interactionField(initialSettings(scene))!
    expect(weather).toEqual(interactionField(initialSettings(original)))
    expect(scenario(scene).sky.landscapeId).toBe('mountain-valley')
    const utc = scene.startUtcMs + scene.peakMs
    const sky = observeAt({ site: site(scene), epochUtcMs: utc }, 0)
    const base = environment(sky, { ...scenario(scene).sky.conditions, atmosphere: 2 })
    const disk = source === 'moon' ? base.moon : sky.sun
    expect(prairie(disk)).toBe(false)
    expect(valley(disk)).toBe(true)
    const exposed = sample(base, weather, utc, prairie)
    const sheltered = sample(base, weather, utc, valley)
    const loss = source === 'moon' ? 'moonLoss' : 'sunLoss'
    expect(exposed[source]).toBeLessThan(0.5)
    expect(exposed[loss]).toBe(1 - exposed[source])
    expect(sheltered[source]).toBe(exposed[source])
    expect(sheltered[loss]).toBe(0)
    expect(sheltered.ambientLux).toBeGreaterThan(0)
    expect(sheltered.diffuseWithoutAurora).not.toBe(1)
    if (source === 'sun') {
      // The low Sun is behind the ridge while the Moon remains in the open.
      expect(sheltered.moonLoss).toBeGreaterThan(0)
      expect(sheltered.moonLoss).toBe(exposed.moonLoss)
      expect(sheltered.directLux).toBeGreaterThan(0)
    } else {
      expect(sheltered.directLux).toBe(0)
      expect(sheltered.baselineLux).toBe(sheltered.ambientLux)
    }
    expect(sample(base, weather, utc, prairie)).toEqual(exposed)
  }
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
