import { assert, expect, it, vi } from 'vitest'
import { jobs } from './observerTestHarness'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { flight, flightCompatibility } from '../persistence/flight'
import { sampleTrain } from '../persistence/studiesFixture'
import { read } from '../persistence/workspaceReader'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { breakupDefaults } from '../simulation/fragmentation/settings'
import { useExperimentHistory } from './experimentHistory'
import type { CapturedInvestigation, FlightContext } from './flightCapture'
import { useFlightInspection } from './useFlightInspection'

const scenario = guideScenario()
const sky = scenario.sky
const entries = createArrivals(sky.seed).between(
  sky.epochUtcMs,
  sky.epochUtcMs + 60000,
  entryRegion(sky.site, 150),
)
const first = entries[0]!
const second = entries[1]!

function context(utcMs = first.utcMs): FlightContext {
  return {
    utcMs: utcMs + 15.25,
    view: { azimuth: 220, altitude: 10, fov: 1 },
    rate: 0.05,
    paths: true,
    follow: false,
    loop: true,
    panel: 'experiment',
    showComponents: true,
    landscapeId: 'mountain-valley',
    conditions: { ...sky.conditions, limit: 0 },
    folded: true,
    metric: 'mass',
    graphRange: [utcMs, utcMs + 45.5],
  }
}

it('keeps the parked Flight controls and original body distinct from an experimental override', () => {
  const ui = useFlightInspection()
  const history = useExperimentHistory(ui)
  const saved = context()
  expect(history.capture(saved)).toBeNull()
  ui.structure = 'erosion'
  ui.select(first, true)
  history.begin()
  expect(ui.skyBreakup).not.toBeNull()
  const raw = history.capture(saved)!
  expect(raw.baseline.trial).toBeNull()
  expect(raw.baseline.breakup).toBeNull()
  expect(raw.trial).toBeNull()
  expect(raw.breakup).toBeNull()
  expect(raw.entry).not.toHaveProperty('radiantEci')
  expect(raw.skyPeakMs).toBe(ui.selectedFlight?.peakMs)
  expect(raw).toMatchObject({
    ...saved,
    graphRange: { fromMs: first.utcMs, toMs: first.utcMs + 45.5 },
  })
  expect(raw.conditions).not.toBe(saved.conditions)
  expect(raw.view).not.toBe(saved.view)
  expect(ui.paths).toBe(false)
  expect(ui.panel).toBeNull()
  expect(history.changed()).toBe(false)

  ui.experiment(ui.originalTrial!)
  expect(history.changed()).toBe(false)
  const request = history.capture(saved)!
  expect(request.baseline.trial).toBeNull()
  expect(request.trial).toEqual(ui.originalTrial)
  expect(request.breakup).toEqual(ui.skyBreakup)
})

it('captures guided, pending, failed and reverted trial inputs without dispatch or history changes', () => {
  const ui = useFlightInspection()
  const history = useExperimentHistory(ui)
  ui.select(first, true)
  const guided = { ...ui.originalTrial!, massMg: 316 }
  const initial = breakupDefaults('split')
  ui.experiment(guided, initial)
  ui.editFlash({ mode: 'physical' })
  vi.advanceTimersByTime(65)
  while (jobs.length) jobs.shift()!.reply()
  expect(ui.trialStatus).toBe('ready')
  history.begin()
  const requested = { ...guided, massMg: 4000 }
  const replacement = breakupDefaults('erosion')
  ui.experiment(requested, replacement)
  ui.appearanceSlot = 'B'
  ui.editExposure({ shutterMs: 16 })
  ui.graphProbe = { azimuthDeg: 220, altitudeDeg: 0 }
  ui.pinnedProbe = { azimuthDeg: 30, altitudeDeg: 40 }
  ui.useMaterial = true
  ui.spectral = true
  ui.emissionTab = 'evolution'
  ui.chooseElements('signal')
  ui.flightStep = 100
  const queued = vi.getTimerCount()
  const pending = structuredClone(history.capture(context())!)
  expect(jobs).toHaveLength(0)
  expect(vi.getTimerCount()).toBe(queued)
  expect(ui.trialStatus).toBe('calculating')
  expect(pending).toMatchObject({
    trial: requested,
    breakup: replacement,
    baseline: { trial: guided, breakup: initial },
    previous: { trial: { experiment: guided, breakup: initial } },
    appearanceA: { illumination: { mode: 'physical' } },
    appearanceB: { exposure: { shutterMs: 16 } },
    appearanceSlot: 'B',
    elementMetric: 'signal',
    step: 100,
    spectral: true,
    useMaterial: true,
    graphProbe: ui.graphProbe,
    pinnedProbe: ui.pinnedProbe,
  })
  const stamped = { ...pending, compatibility: flightCompatibility(scenario, pending) }
  expect(read(flight(scenario), stamped)).toEqual({ ok: true, value: stamped })
  vi.advanceTimersByTime(65)
  expect(jobs).toHaveLength(1)
  jobs.shift()!.reply(true)
  expect(ui.trialStatus).toBe('failed')
  expect(history.capture(context())).toEqual(pending)
  expect(ui.trialStatus).toBe('failed')
  expect(history.last.value).toBeNull()
  expect(history.changed()).toBe(true)
  expect(jobs).toHaveLength(0)
  ui.restorePreviousTrial()
  expect(history.capture(context())?.trial).toEqual(guided)
  expect(pending.trial).toEqual(requested)
})

it('retains the previous study and drafts while reading another meteor mid-calculation', () => {
  const ui = useFlightInspection()
  const history = useExperimentHistory(ui)
  ui.select(first, true)
  history.begin()
  while (jobs.length) jobs.shift()!.reply()
  ui.activate('thermal')
  ui.trainEnabled = true
  ui.editTrain({ diffusivity: 150 })
  const original = context()
  const flight = history.capture(original)!
  const train = sampleTrain(flight.entry)
  const captured: CapturedInvestigation = {
    flight,
    train,
    recovery: null,
    drafts: [{ editor: 'train', field: 'radiusM', text: '0' }],
  }
  history.remember(original.utcMs, original.view, null, train.endOffsetMs, captured)
  const saved = history.last.value!
  ui.select(second, true)
  history.begin()
  ui.camo = true
  ui.request('thermal')
  const pending = [...jobs]
  const secondFlight = history.capture(context(second.utcMs))
  assert(secondFlight)
  expect(secondFlight.entry.id).toBe(second.id)
  expect(secondFlight.settings.camo).toBe(true)
  expect(secondFlight.baseline.settings.camo).toBe(false)
  expect(jobs).toEqual(pending)
  expect(history.changed()).toBe(true)
  expect(history.last.value).toBe(saved)
  expect(saved.investigation).toEqual(captured)
  history.apply(saved)
  expect(ui.selected?.id).toBe(first.id)
  expect(ui.parkedTrain).toEqual(train)
  expect(history.changed()).toBe(true)
})
