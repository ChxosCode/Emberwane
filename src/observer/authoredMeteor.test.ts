import { shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { duplicateMeteor, resolveMeteor } from '../scenarios/meteors'
import { referenceMeteor, valid } from '../scenarios/meteors/fixture'
import { compileComposition, compositionProfiles } from '../simulation/composition'
import { compileMaterialEmission } from '../simulation/emission/composition'
import { solveTrace } from '../simulation/solutions'
import {
  captureMeteor,
  meteorCalculation,
  newMeteorId,
  type AuthoringRequest,
} from './authoredMeteor'
import { decodeFlight } from './flightCalculation'
import { jobs } from './observerTestHarness'
import { useFlightInspection } from './useFlightInspection'

const request: AuthoringRequest = { id: 'authored:trial-1', hasDrafts: false }

function settle() {
  vi.advanceTimersByTime(65)
  while (jobs.length) jobs.shift()!.reply()
}

function select(name: 'GEM' | 'PER' = 'GEM') {
  const { values, entry, shower } = referenceMeteor(name)
  const { sky } = guideScenario(name === 'GEM' ? 'watch' : 'watchPerseids')
  const ui = useFlightInspection(undefined, shallowRef(shower))
  ui.select(entry, true)
  settle()
  return { ui, sky, values }
}

it('allocates independent IDs outside the simulation and keeps one ID across repeated reviews', () => {
  const { ui, sky, values } = select()
  ui.experiment(values.experiment)
  settle()
  const id = newMeteorId()
  expect(id).toMatch(/^authored:[0-9a-f]{32}$/)
  expect(newMeteorId()).not.toBe(id)
  const reviewed = valid(captureMeteor(ui, sky, { ...request, id }))
  expect(valid(captureMeteor(ui, sky, { ...request, id }))).toEqual(reviewed)
})

it.each(['GEM', 'PER'] as const)(
  'reconstructs only the reviewed whole %s trial through the worker contract',
  (name) => {
    const { ui, sky, values } = select(name)
    const trial = { ...values.experiment, massMg: 710, speedKmS: 42 }
    ui.experiment(trial, values.breakup)
    settle()
    expect(ui.trialStatus).toBe('ready')
    const original = ui.active!
    expect(original.system!.branches.length).toBeGreaterThan(1)
    ui.componentId = original.system!.branches.at(-1)!.id
    ui.compare = true
    ui.setSource(true)
    ui.compositionSettings = compositionProfiles.enriched
    ui.emissionSettings = { sodium: 1.3, iron: 1.7, lines: 0.29, evolution: true }
    ui.appearanceSlot = 'B'
    ui.editAppearance({ optics: 'reference', glare: 0.2 })
    ui.editExposure({ shutterMs: 13, tracking: true })
    ui.editFlash({ mode: 'inspect', gain: 10000 })
    ui.editSurface({ tiltDeg: 35 })
    ui.pinnedProbe = { altitudeDeg: 10, azimuthDeg: 24 }
    ui.enhanced = true
    ui.trainEnabled = true
    ui.editTrain({ diffusivity: 180 })
    const chosen = ui.componentId
    const before = vi.getTimerCount()
    const event = valid(captureMeteor(ui, sky, request))
    expect(event.definition).toStrictEqual({
      version: 1,
      id: request.id,
      role: 'replacement',
      source: values.source,
      time: values.time,
      profile: 'reference',
      experiment: trial,
      breakup: values.breakup,
      spectrum: {
        kind: 'material',
        composition: compositionProfiles.enriched,
        settings: { lines: 0.29, evolution: true },
      },
      appearance: null,
      compatibility: expect.any(Object),
    })
    expect(vi.getTimerCount()).toBe(before)
    expect(jobs).toHaveLength(0)
    expect(ui.componentId).toBe(chosen)
    expect(ui.active).toBe(original)
    expect(ui.selected!.id).toBe(values.source.id)
    const color = ui.materialEmission!.colorAt(original.peakMs)
    const raw = JSON.stringify(event.definition)
    ui.editAppearance({ corePx: 2 })
    ui.resetTrial()
    ui.resetEmission()
    expect(JSON.stringify(event.definition)).toBe(raw)
    const restored = valid(resolveMeteor(JSON.parse(raw), sky.epochUtcMs))
    const job = structuredClone(meteorCalculation(restored, 31))
    expect(job).toMatchObject({ serial: 31, model: 'experiment', camo: false, shell: false })
    const trace = solveTrace(job.entry, job.model, job.experiment, {
      profile: job.profile,
      breakup: job.breakup!,
    })
    const reply = { trace, profile: job.profile, showerKey: job.showerKey, serial: job.serial }
    const { solution } = decodeFlight(job, structuredClone(reply))
    expect(solution.entry).toEqual(restored.entry)
    expect(solution.peakMs).toBe(original.peakMs)
    expect(solution.sample(original.peakMs)).toStrictEqual(original.sample(original.peakMs))
    const recipe = restored.definition.spectrum
    if (recipe?.kind !== 'material') throw Error('Expected a material spectrum')
    const emission = compileMaterialEmission(
      solution,
      compileComposition(solution, recipe.composition),
      recipe.settings,
    )
    expect(emission.entryId).toBe(request.id)
    expect(emission.colorAt(solution.peakMs)).toEqual(color)
    const sibling = valid(duplicateMeteor(restored.definition, 'authored:sibling', sky.epochUtcMs))
    expect(() => decodeFlight(meteorCalculation(sibling, 31), reply)).toThrow(/trajectory/)
    expect(() => decodeFlight(job, { ...reply, serial: 32 })).toThrow(/response/)
  },
)

it('excludes unselected appearance and spectral recipes and accepts only explicit optical fields', () => {
  const { ui, sky, values } = select()
  ui.experiment(values.experiment)
  settle()
  ui.editAppearance({ corePx: 1.3, envelope: 0.24, glare: 0 })
  ui.editExposure({ shutterMs: 123 })
  ui.editFlash({ mode: 'inspect' })
  ui.appearanceSlot = 'B'
  ui.editAppearance({ corePx: 2 })
  ui.compositionSettings = compositionProfiles.depleted
  ui.setSource(false)
  const added = valid(captureMeteor(ui, sky, { ...request, role: 'addition', appearance: 'A' }))
  expect(added.definition.appearance).toEqual({
    optics: 'refined',
    corePx: 1.3,
    envelope: 0.24,
    glare: 0,
  })
  expect(added.definition.spectrum).toEqual({ kind: 'lines', settings: ui.emissionSettings })
  expect(added.definition.compatibility.composition).toBeNull()
  expect(added.entry.draws?.observer).toBe(request.id)
  ui.spectral = false
  const skyLook = valid(captureMeteor(ui, sky, request))
  expect(skyLook.definition.appearance).toBeNull()
  expect(skyLook.definition.spectrum).toBeNull()
  expect(skyLook.definition.compatibility.emission).toBeNull()
})

it('rejects drafts, incomplete or superseded trials and a failed request with a retained predecessor', () => {
  const { ui, sky, values } = select()
  const read = () => captureMeteor(ui, sky, request)
  expect(read().ok).toBe(false)
  ui.experiment(values.experiment)
  expect(read().ok).toBe(false)
  settle()
  expect(read().ok).toBe(true)
  expect(captureMeteor(ui, sky, { ...request, hasDrafts: true }).ok).toBe(false)
  ui.experiment({ ...values.experiment, massMg: 320 })
  vi.advanceTimersByTime(65)
  const obsolete = jobs.shift()!
  ui.experiment({ ...values.experiment, massMg: 321 })
  obsolete.reply()
  expect(read().ok).toBe(false)
  vi.advanceTimersByTime(65)
  jobs.shift()!.reply(true)
  expect(ui.trialStatus).toBe('failed')
  expect(ui.lastSuccessfulTrial).toEqual(values.experiment)
  expect(read().ok).toBe(false)
  ui.restorePreviousTrial()
  expect(read().ok).toBe(false)
  settle()
  expect(valid(read()).definition.experiment).toEqual(values.experiment)
  ui.activate('thermal')
  expect(read().ok).toBe(false)
  ui.activate('experiment')
  ui.trainMode = true
  expect(read().ok).toBe(false)
  ui.trainMode = false
  ui.recoveryMode = true
  expect(read().ok).toBe(false)
})

it('rejects a changed original entry, source sky or trial even if its earlier solution was ready', () => {
  const { ui, sky, values } = select()
  ui.experiment(values.experiment)
  settle()
  expect(captureMeteor(ui, { ...sky, seed: 37 }, request).ok).toBe(false)
  expect(captureMeteor(ui, { ...sky, minimumMg: 1000 }, request).ok).toBe(false)
  expect(captureMeteor(ui, { ...sky, profile: 'variable' }, request).ok).toBe(false)
  ui.profile = 'mixture'
  expect(captureMeteor(ui, { ...sky, profile: 'mixture' }, request).ok).toBe(false)
  ui.profile = 'reference'
  const selected = ui.selected!
  ui.selected = { ...selected, massMg: 3 }
  expect(captureMeteor(ui, sky, request).ok).toBe(false)
  ui.selected = selected
  ui.trial = { ...values.experiment, speedKmS: 50 }
  expect(ui.trialStatus).toBe('ready')
  expect(captureMeteor(ui, sky, request).ok).toBe(false)
})
