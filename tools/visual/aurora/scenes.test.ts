import { expect, it } from 'vitest'
import { exampleObservation } from '../../../src/observer/examples'
import { resolveScenario } from '../../../src/scenarios'
import { resolveMeteorSet } from '../../../src/scenarios/meteors'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { numericalSolution, solveTrace } from '../../../src/simulation/solutions'
import { scenes as visualScenes } from '../scenes'
import { scenes, studyScenario } from './scenes'

it('keeps ten distinct scenes and five forms in a plain validated sky on both landscapes', () => {
  expect(new Set(scenes.map((s) => s.id)).size).toBe(10)
  expect(new Set(scenes.map((s) => s.form)).size).toBe(5)
  for (const scene of scenes) {
    for (const landscape of ['open-prairie', 'mountain-valley'] as const) {
      const scenario = studyScenario(scene, landscape)
      const resolved = resolveScenario(scenario)
      if (!resolved.ok) throw Error(JSON.stringify(resolved.issues))
      expect(resolved.resolved.openingUtcMs).toBe(scene.startUtcMs)
      expect(scenario.opening).toMatchObject({ view: scene.view, rate: 1, autoplay: false })
      expect(scenario.sky.landscapeId).toBe(landscape)
      expect(scenario.presentation).toMatchObject({
        appearance: 'natural',
        optics: 'refined',
        spectral: false,
        enhanced: false,
        twinkling: false,
        grassMotion: false,
      })
      expect(scenario).not.toHaveProperty('settings')
      expect(scenario.meteors?.length ?? 0).toBe(scene.id === 'AU08' ? 2 : 0)
    }
  }
})

it.each([
  ['AU07', 'V03'],
  ['AU09', 'V06'],
])('retains the exact %s comparison meteor, framing and exposure instant from %s', (id, ref) => {
  const scene = scenes.find((s) => s.id === id)!
  const target = visualScenes.find((s) => s.id === ref)!
  const at = scene.startUtcMs + scene.peakMs
  expect(at).toBe(Date.parse(target.epoch))
  expect(scene.view).toEqual(target.view)
  const { sky, presentation } = studyScenario(scene)
  expect(presentation.flights).toBe(true)
  expect(sky.conditions.moonlight).toBe(true)
  const selected = createFlightQuery(sky.site, sky.seed)(at - 1, at + 1).find(
    (f) => f.entry.id === target.entry,
  )
  expect(selected!.entry.massMg).toBeGreaterThanOrEqual(sky.minimumMg)
  expect(Math.abs(selected!.peakMs - at)).toBeLessThan(1)
})

it('opens above northern Chile at the Galactic center comparison', () => {
  const scene = scenes.find((s) => s.id === 'AU06')!
  const source = exampleObservation('galaxy')
  expect(studyScenario(scene).sky.site).toEqual(source.site)
  expect(scene.startUtcMs + scene.peakMs).toBe(source.epochUtcMs)
})

it('preserves fixed and relative D02 clocks and both full precision emission peaks', () => {
  const scene = scenes.find((s) => s.id === 'AU08')!
  const reference = studyScenario(scene)
  // Re-seeding the atmospheric pattern must not re-roll the stream or its authored pair.
  expect(studyScenario({ ...scene, seed: scene.seed + 1 })).toStrictEqual(reference)
  const { sky, meteors } = reference
  expect(scene.startUtcMs - sky.epochUtcMs).toBe(4033)
  expect(meteors!.map((event) => event.time.kind).sort()).toEqual(['absolute', 'relative'])
  const set = resolveMeteorSet(meteors!, sky.epochUtcMs)
  if (!set.ok) throw Error(JSON.stringify(set.issues))
  for (const { incident, definition } of set.value.events) {
    const trial = solveTrace(incident, 'experiment', definition.experiment, {
      profile: definition.profile,
    })
    expect(numericalSolution(trial).peakMs).toBe(scene.startUtcMs + scene.peakMs)
  }
})
