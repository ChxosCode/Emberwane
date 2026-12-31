import { expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { start, capture, settle, jobs } from './observerTestHarness'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { checkpointVersionFor } from '../persistence/contracts'
import { encodeScenarioFile, readScenarioFile } from '../scenarios/file'
import { createScenario, resolveScenario } from '../scenarios'
import { winterSky } from './winterSky'
import { reportSource } from './skyProtocol'
import { observingConditions } from '../simulation/visibility/environment'
import { initialObservation, examples, type ExampleId } from './examples'
import { previewSetup, setupDraft } from './setupDraft'

it('opens new skies in Phase B and preserves the original across chained guides, restart and resume', async () => {
  const app = await start()
  expect(capture(app)).toMatchObject({ formatVersion: 8, sky: { atmosphere: 2, lunarEclipses: 1 } })
  expect(previewSetup(setupDraft(app.observationSetup()))?.optics.air?.extinction).toBe(0.2)
  for (const id of Object.keys(examples) as ExampleId[]) {
    expect(initialObservation(id).atmosphere).toBe(id === 'demo' ? undefined : 2)
    expect(initialObservation(id).lunarEclipses).toBe(id === 'demo' ? undefined : 1)
  }
  const legacy = guideScenario()
  expect(await app.activateScenario(legacy)).toMatchObject({ ok: true })
  expect(app.optics.value?.air).toBeNull()
  expect(capture(app)).toEqual(legacy)
  app.launchExample('watchPerseids')
  await settle()
  expect(app.optics.value?.air).not.toBeNull()
  app.launchExample('moonlit')
  await settle()
  expect(capture(app).sky.atmosphere).toBe(2)
  app.leaveExample()
  await settle()
  expect(capture(app)).toEqual(legacy)
  app.openMap(app.observationSetup())
  await settle()
  expect(capture(app).formatVersion).toBe(1)
  const old = await app.captureWorkspace()
  if (!old.ok) throw Error(old.message)
  expect(checkpointVersionFor(old.snapshot.scenario)).toBe(2)
  expect(await app.restoreWorkspace(old.snapshot)).toMatchObject({ ok: true })
  expect(app.optics.value?.air).toBeNull()
})
it('round-trips all v4 variants with closed fields, immutable events and an independent checkpoint revision', async () => {
  const w = winterSky()
  for (const meteors of [true, false])
    for (const aurora of [true, false]) {
      const made = createScenario({
        sky: w.sky,
        opening: w.opening,
        presentation: w.presentation,
        ...(meteors ? { meteors: w.meteors! } : {}),
        ...(aurora ? { aurora: w.aurora! } : {}),
      })
      if (!made.ok) throw Error('Could not create sky')
      const sky = made.scenario
      expect(sky.formatVersion).toBe(4)
      expect(checkpointVersionFor(sky)).toBe(5)
      const file = encodeScenarioFile('New sky', sky)
      if (!file.ok) throw Error(file.message)
      const read = await readScenarioFile(file.blob)
      expect(read).toMatchObject({ ok: true, value: { fileVersion: 4, scenario: sky } })
      for (const formatVersion of [1, 2, 3])
        expect(resolveScenario({ ...sky, formatVersion }).ok).toBe(false)
      for (const atmosphere of [undefined, null, 1, 3, '2'])
        expect(resolveScenario({ ...sky, sky: { ...sky.sky, atmosphere } }).ok).toBe(false)
      expect(resolveScenario({ ...sky, sky: { ...sky.sky, privateState: true } }).ok).toBe(false)
    }
  const old = guideScenario()
  expect(resolveScenario({ ...old, formatVersion: 4 }).ok).toBe(false)
  const base = { ...old.sky, showerKey: 'GEM', startMs: old.sky.epochUtcMs }
  expect(reportSource(base, 1)).not.toEqual(
    reportSource({ ...base, conditions: observingConditions({ ...old.sky, atmosphere: 2 }) }, 1),
  )
})
it('inherits per Flight slot and preserves isolated overrides through private reconstruction', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  expect(app.inspectFeatured()).toBe(true)
  await settle()
  const ui = app.inspection
  ui.activate('thermal')
  await settle()
  ui.editFlash({ mode: 'inspect', gain: 1000 })
  ui.appearanceSlot = 'B'
  ui.editFlash({ directionality: 0.35 })
  expect(ui.appearance.illumination.localAir).toBe(true)
  app.conditions.value = { ...app.conditions.value, extinction: 0.45 }
  await nextTick()
  expect(ui.appearance.illumination.aerosolShare).toBe(0.457)
  const saved = await app.captureWorkspace()
  if (!saved.ok) throw Error(saved.message)
  expect(saved.snapshot.scenario.sky.conditions.extinction).toBe(0.2)
  expect(saved.snapshot.investigation?.flight.appearanceB.illumination.localAir).toBe(true)
  expect(JSON.stringify(saved.snapshot.scenario)).not.toContain('localAir')
  app.exitFlight('return')
  await settle()
  const pending = app.restoreWorkspace(saved.snapshot)
  let finished = false
  void pending.then(() => {
    finished = true
  })
  await vi.waitFor(() => {
    if (app.confirmation.value) app.resolveConfirmation(true)
    while (jobs.length) jobs.shift()!.reply()
    expect(finished).toBe(true)
  })
  expect(await pending).toMatchObject({ ok: true })
  expect(ui.appearance.illumination.directionality).toBe(0.35)
  ui.appearanceSlot = 'A'
  expect(ui.appearance.illumination.aerosolShare).toBeGreaterThan(0.7)
  expect(ui.appearanceA.illumination.localAir).toBeUndefined()
  ui.appearanceSlot = 'B'
  ui.resetAtmosphere()
  expect(ui.appearance.illumination.aerosolShare).toBeGreaterThan(0.7)
  expect(ui.appearanceB.illumination.localAir).toBeUndefined()
  ui.editFlash({ scaleHeightKm: 2 })
  ui.copyAppearance()
  ui.resetAtmosphere()
  expect(ui.appearanceA.illumination.scaleHeightKm).toBe(2)
  expect(ui.appearanceB.illumination.scaleHeightKm).toBe(1.2)
})
