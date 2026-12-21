import { expect, it } from 'vitest'
import { lunarAt } from '../../../src/astronomy/lunar'
import { observeAt } from '../../../src/astronomy/observation'
import { horizontalToEnu } from '../../../src/astronomy/frames'
import { buildAurora } from '../../../src/simulation/aurora/curtains'
import { sampleAurora } from '../../../src/simulation/aurora/sampling'
import { exampleObservation } from '../../../src/observer/examples'
import { resolveScenario } from '../../../src/scenarios'
import { resolveMeteorSet } from '../../../src/scenarios/meteors'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { numericalSolution, solveTrace } from '../../../src/simulation/solutions'
import { scenes as visualScenes } from '../scenes'
import { configure, studyAurora } from './bridge'
import { referenceSettings, scenes, siteOf, studyScenario } from './scenes'
import type { SceneId } from './settings'

const shot = (id: SceneId) => scenes.find((s) => s.id === id)!

it('keeps the 10 references and 12 simulations in plain validated skies on both landscapes', () => {
  expect(new Set(scenes.map((s) => s.id)).size).toBe(22)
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
      expect(scenario.sky).not.toHaveProperty('aurora')
      expect(scenario.meteors?.length ?? 0).toBe(scene.id === 'AU08' ? 2 : 0)
    }
  }
})

it.each([
  ['AU07', 'V03'],
  ['AF11', 'V03'],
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

it('isolates geomagnetic activity in the Chicago pair, preserving the meteor population', () => {
  const quiet = shot('AF06')
  const storm = shot('AF07')
  expect(studyScenario(quiet)).toEqual(studyScenario(storm))
  expect(referenceSettings(quiet, 'F')).toEqual({ ...referenceSettings(storm, 'F'), kp: 1 })
  expect(storm.kp).toBe(9)
})

it('observes both hemispheres in darkness and frames the bright Moon', () => {
  for (const id of ['AF02', 'AF05', 'AF09'] as const) {
    const scene = shot(id)
    const { sky } = studyScenario(scene)
    expect(Math.sign(sky.site.latitudeDeg)).toBe(id === 'AF05' ? -1 : 1)
    const observation = observeAt(sky, scene.peakMs / 1000)
    expect(observation.sun.altitudeDeg).toBeLessThan(-18)
    if (id === 'AF09') {
      const moon = lunarAt(observation)
      expect(moon.fraction).toBeGreaterThan(0.95)
      expect(Math.abs(moon.azimuthDeg - scene.view.azimuth)).toBeLessThan(scene.view.fov / 2)
      expect(Math.abs(moon.altitudeDeg - scene.view.altitude)).toBeLessThan(scene.view.fov / 2)
    }
  }
})

it('keeps F settings outside the sky and anchors creative placements to the opening', () => {
  for (const scene of scenes) {
    for (const method of ['F', 'off', 'A', 'B'] as const) {
      const settings = referenceSettings(scene, method)
      configure({
        scene: scene.id,
        settings,
        anchor: siteOf(scene),
        azimuth: scene.view.azimuth,
        startUtcMs: scene.startUtcMs,
      })
      const native = studyAurora()
      if (method !== 'F') {
        expect(native).toBeNull()
        continue
      }
      expect(studyAurora()).toBe(native)
      expect(native!.settings).toMatchObject({
        revision: 1,
        motionOriginUtcMs: scene.startUtcMs,
        seed: scene.seed,
        quality: 'standard',
      })
      const placement = native!.settings.placement
      if (scene.id.startsWith('AU') || scene.id === 'AF12')
        expect(placement).toMatchObject({
          kind: 'creative',
          anchor: siteOf(scene),
          bearingDeg: scene.view.azimuth,
        })
      else expect(placement).toEqual({ kind: 'oval' })
    }
  }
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

it('places the AF11 crossing against a bright curtain and keeps a dark comparison at seed 311', () => {
  const scene = shot('AF11')
  const { azimuth, altitude } = scene.view
  const axis = horizontalToEnu({ azimuthDeg: azimuth, altitudeDeg: altitude })
  const light = (seed: number) => {
    const frame = buildAurora(
      { ...referenceSettings(scene, 'F'), revision: 1, placement: { kind: 'oval' }, seed },
      siteOf(scene),
      scene.startUtcMs + scene.peakMs,
    )
    return sampleAurora(frame, axis).green
  }
  expect(light(scene.seed)).toBeGreaterThan(0.2)
  expect(light(311)).toBeLessThan(0.01)
})
