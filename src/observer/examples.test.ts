import { expect, it, vi } from 'vitest'
import {
  capture,
  draw,
  jobs,
  readSky,
  setView,
  settle,
  start,
  startExploration,
} from './observerTestHarness'
import { nextTick } from 'vue'
import { firstInstant } from './observationTime'
import { enuToHorizontal } from '../astronomy/frames'
import { defaultConditions } from '../simulation/visibility/environment'
import { assessFlight, environmentAtPeak } from '../simulation/visibility/sightings'
import { createFlightQuery } from '../simulation/flights/region'
import { flightObserver } from '../simulation/flights/observer'
import { maskFixture } from '../landscapes/maskFixture'
import { obstructionFor } from '../landscapes/obstruction'
import { exampleEntry, exampleObservation, examples, exampleView } from './examples'
import { createEntryView, ENTRY_SEED } from './entries'
import { geminidShower, perseidShower } from '../simulation/showers'
import { initialView } from './view'
import { naturalMeteors } from '../simulation/arrivals/controls'

it('identifies the designated crossing by stream ID and UTC even with preceding arrivals', () => {
  const { site, epochUtcMs } = exampleObservation('watch')
  const view = createEntryView(site, epochUtcMs, ENTRY_SEED)
  const timeline = view(epochUtcMs, 262, 0.2).timeline
  const selected = exampleEntry(timeline)!
  expect(selected.massMg).toBeCloseTo(110.734, 3)
  expect(exampleEntry([{ ...selected, id: 'different' }])).toBeUndefined()
  expect(exampleEntry([{ ...selected, utcMs: selected.utcMs + 1 }])).toBeUndefined()
})

it.each(['flight', 'guide'] as const)(
  'returns from a %s to the last presented frame at 3600×',
  async (kind) => {
    const app = await start()
    const startMs = app.observationSetup().observation.epochUtcMs
    app.rate.value = 3600
    await nextTick()
    vi.advanceTimersByTime(20)
    draw()
    const presented = app.snapshot.value!.utcMs
    expect(presented).toBe(startMs + 72000)
    // The next frame is still 57.6 simulated seconds away.
    vi.advanceTimersByTime(16)
    if (kind === 'flight') {
      app.inspectEntry(app.entryWindow.value!.timeline[0]!, true)
      await settle()
      app.exitFlight('return')
    } else {
      app.launchExample('watchPerseids')
      await settle()
      app.leaveExample()
    }
    expect(app.snapshot.value!.utcMs).toBe(presented)
    expect(app.playing.value).toBe(true)
    expect(app.rate.value).toBe(3600)
  },
)

it.each([
  { layer: 'temporarily suspended', flights: true },
  { layer: 'explicitly disabled', flights: false },
])(
  'preserves $layer Classical flights across a guided visit and a pause at 60×',
  async ({ flights }) => {
    const app = await start()
    const settings = { ...app.observationSetup(), model: 'classical' as const, flights }
    app.openMap(settings)
    app.rate.value = 60
    await nextTick()
    vi.advanceTimersByTime(100)
    draw()
    const utcMs = settings.observation.epochUtcMs + 6000
    expect(app.snapshot.value?.utcMs).toBe(utcMs)
    expect(app.navigating.value).toBe(flights)
    expect(readSky).not.toHaveBeenCalled()
    const fast = capture(app)
    expect(fast.presentation.flights).toBe(flights)
    expect(fast.opening).toMatchObject({
      time: { kind: 'absolute', utcMs },
      rate: 60,
      autoplay: false,
    })

    app.launchExample('watchPerseids')
    await settle()
    expect(app.observationSetup().shower.id).toBe('PER')
    app.leaveExample()
    await settle()
    expect(app.observationSetup()).toEqual(settings)
    expect(app.snapshot.value?.utcMs).toBe(utcMs)
    expect(app.playing.value).toBe(true)
    expect(app.rate.value).toBe(60)
    expect(app.navigating.value).toBe(flights)
    expect(capture(app)).toStrictEqual(fast)
    expect(readSky).not.toHaveBeenCalled()

    // Pausing restores numerical coverage only when the layer was requested.
    app.playing.value = false
    await settle()
    expect(app.navigating.value).toBe(false)
    expect(app.inspection.flightsEnabled).toBe(flights)
    if (flights) expect(readSky).toHaveBeenCalledWith(utcMs, settings.minimumMg, false)
    else expect(readSky).not.toHaveBeenCalled()
  },
)

it('captures an explicit seek without requesting or releasing pending numerical coverage', async () => {
  const app = await start()
  app.openMap({ ...app.observationSetup(), model: 'thermal' })
  const utcMs = app.observationSetup().observation.epochUtcMs + 10_000.25
  app.skip(10.00025)
  readSky.mockReturnValueOnce(null)
  draw()
  expect(readSky).toHaveBeenLastCalledWith(utcMs, 0.2, true)
  expect(app.preparation.value).toBe('waiting')
  vi.advanceTimersByTime(2000)
  expect(capture(app).opening.time).toEqual({ kind: 'absolute', utcMs })
  expect(app.preparation.value).toBe('waiting')
  expect(app.playing.value).toBe(true)
  expect(readSky).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1000)
  draw()
  expect(readSky).toHaveBeenLastCalledWith(utcMs, 0.2, true)
  expect(app.preparation.value).toBe('ready')
})

it('captures the return sky throughout Flight, Train and Recovery without consuming private work', async () => {
  const app = await start()
  app.playing.value = false
  app.rate.value = 5
  Object.assign(app.view, { azimuth: 125, altitude: 37, fov: 81 })
  await nextTick()
  const original = capture(app)
  const ui = app.inspection
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  await settle()
  ui.experiment({ ...ui.originalTrial!, massMg: 316 })
  ui.enhanced = true
  ui.appearanceSlot = 'B'
  ui.editExposure({ shutterMs: 16 })
  app.conditions.value = { ...defaultConditions, skyMag: 17, observerSeed: 42 }
  expect(capture(app)).toStrictEqual(original)
  await settle()
  ui.activate('experiment')
  expect(ui.thermal?.experiment?.massMg).toBe(316)
  app.beginTrain()
  ui.editTrain({ afterglow: 0 })
  await settle()
  expect(capture(app)).toStrictEqual(original)
  expect(ui.trainMode).toBe(true)
  app.leaveTrain()
  app.beginRecovery()
  app.recovery.nextMag = 5
  await settle()
  const cursor = ui.utcMs
  expect(capture(app)).toStrictEqual(original)
  expect(ui.recoveryMode).toBe(true)
  expect(ui.utcMs).toBe(cursor)
  expect(app.conditions.value.skyMag).toBe(17)
  app.exitFlight('return')
  expect(capture(app)).toStrictEqual(original)
  expect(app.canRestore.value).toBe(true)
  app.restoreExperiment()
  await settle()
  expect(ui.trial?.massMg).toBe(316)
  expect(ui.appearanceB.exposure.shutterMs).toBe(16)
  expect(ui.trainSettings.afterglow).toBe(0)
  app.beginRecovery()
  expect(ui.recoveryMode).toBe(true)
  expect(app.recovery.nextMag).toBe(5)
})

it.each(['Train', 'Recovery'] as const)(
  'rolls back an unopened %s to the exact Flight cursor and controls',
  async (study) => {
    const app = await start()
    app.launchExample('inspect')
    await settle()
    const flight = app.inspection
    flight.panel = 'after'
    flight.loop = true
    flight.follow = false
    flight.trainZoom = true
    flight.trainTarget = 'brightest'
    app.rate.value = 0.25
    app.seekFlight(flight.start + 100, true)
    const utc = flight.utcMs
    const view = { ...app.view }
    if (study === 'Train') app.beginTrain()
    else app.beginRecovery()
    app.holdWorkspace(true)
    expect(flight.utcMs).not.toBe(utc)
    vi.advanceTimersByTime(8000)
    app.cancelStudyLaunch()
    app.holdWorkspace(false)
    expect(flight.utcMs).toBe(utc)
    expect(app.playing.value).toBe(true)
    expect(app.rate.value).toBe(0.25)
    expect(app.view).toEqual(view)
    expect(flight.panel).toBe('after')
    expect(flight.loop).toBe(true)
    expect(flight.trainMode).toBe(false)
    expect(flight.recoveryMode).toBe(false)
    expect(flight.trainEnabled).toBe(false)
    expect(flight.trainZoom).toBe(true)
    expect(flight.trainTarget).toBe('brightest')
  },
)

it('keeps a Recovery pre-roll exact through Continue and a guided visit, with free travel across the anchor', async () => {
  const app = await start()
  app.playing.value = false
  const observation = exampleObservation('inspect')
  app.openMap({ ...app.observationSetup(), observation })
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline, 'inspect')!)
  await settle()
  const flight = app.inspection
  flight.activate('thermal')
  app.beginRecovery()
  const before = flight.start + 100.25
  expect(before).toBeLessThan(observation.epochUtcMs)
  app.seekFlight(before)
  app.exitFlight('continue')
  expect(app.playing.value).toBe(false)
  expect(app.entryWindow.value!.utcMs).toBe(Math.floor(before))
  expect(app.observationSetup().observation).toEqual(observation)
  const continued = capture(app)
  expect(continued.sky.epochUtcMs).toBe(observation.epochUtcMs)
  expect(continued.opening.time).toEqual({ kind: 'absolute', utcMs: before })
  app.launchExample('watchPerseids')
  await settle()
  app.leaveExample()
  expect(app.entryWindow.value!.earliestUtcMs).toBe(firstInstant)
  expect(app.observationSetup().observation).toEqual(observation)
  expect(capture(app).opening.time).toEqual(continued.opening.time)
  app.skip(-10)
  expect(app.entryWindow.value!.utcMs).toBe(Math.floor(before) - 10_000)
  expect(app.entryWindow.value!.startMs).toBe(observation.epochUtcMs - 60_000)
  app.skip(11)
  expect(app.entryWindow.value!.startMs).toBe(observation.epochUtcMs)
  app.skip(-1)
  expect(capture(app).opening.time).toEqual(continued.opening.time)
})

it('applies one complete configuration without carrying the previous timeline or pointing into an inactive sky', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.allSky.value = true
  Object.assign(ui.view, { azimuth: 124, altitude: 28, fov: 41 })
  await nextTick()
  const per = {
    ...ui.observationSetup(),
    shower: perseidShower,
    seed: 12,
    minimumMg: 0.05,
    model: 'thermal' as const,
    profile: 'mixture' as const,
    structure: 'erosion' as const,
    enhanced: true,
    entries: true,
  }
  const done = vi.fn()
  ui.openMap(per, done)
  expect(done).toHaveBeenCalledTimes(1)
  expect(ui.observationSetup()).toEqual(per)
  expect(ui.allSky.value).toBe(false)
  expect(ui.snapshot.value!.radiant).toBeNull()
  expect(ui.view).toEqual({ azimuth: 124, altitude: 28, fov: 41 })
  expect(ui.entryWindow.value!.timeline).toEqual([])
  ui.openMap({ ...per, observation: exampleObservation('watchPerseids') })
  const radiant = ui.snapshot.value!.radiant!
  expect(ui.view).toEqual({ azimuth: radiant.azimuthDeg, altitude: radiant.altitudeDeg, fov: 41 })
  expect(ui.entryWindow.value!.timeline.length).toBeGreaterThan(0)
  expect(
    ui.entryWindow.value!.timeline.every((e) => e.showerId === 'PER' && e.massMg >= 0.05),
  ).toBe(true)
  expect(ui.playing.value).toBe(false)
  expect(ui.rate.value).toBe(1)
  const before = ui.observationSetup()
  expect(() => ui.openMap({ ...per, shower: geminidShower })).toThrow(/minimum mass/)
  expect(ui.observationSetup()).toEqual(before)
})

it('discards stale Perseid solutions and restores a parked Perseid experiment across Geminid visits', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.openMap({
    ...ui.observationSetup(),
    shower: perseidShower,
    minimumMg: 0.022,
    observation: exampleObservation('watchPerseids'),
  })
  const entry = exampleEntry(ui.entryWindow.value!.timeline, 'inspectPerseid')!
  ui.inspectEntry(entry)
  await settle()
  ui.inspection.experiment({ ...ui.inspection.originalTrial!, massMg: 316 })
  await settle()
  ui.exitFlight('return')
  expect(ui.canRestore.value).toBe(true)
  expect(ui.restoreLabel.value).toMatch(/Perseid experiment .*13 Aug 2026.*08:18:21\.488 UTC/)
  const original = ui.observationSetup()
  const view = { ...ui.view }
  ui.launchExample('inspect')
  expect(jobs.length).toBeGreaterThan(0)
  ui.launchExample('inspectPerseid')
  await settle()
  expect(ui.inspection.selected!.id).toBe(entry.id)
  expect(ui.inspection.active!.model).toBe('empirical')
  expect(ui.inspection.utcMs).toBe(ui.inspection.active!.peakMs)
  expect(ui.inspection.graphSolutions.every((s) => s.entry.id === entry.id)).toBe(true)
  ui.launchExample('watch')
  await settle()
  expect(ui.observationSetup().shower.id).toBe('GEM')
  expect(ui.setupHasSavedWork.value).toBe(true)
  ui.leaveExample()
  await settle()
  expect(ui.observationSetup()).toEqual(original)
  expect(ui.view).toEqual(view)
  expect(ui.playing.value).toBe(false)
  ui.restoreExperiment()
  await settle()
  expect(ui.inspection.selected!.id).toBe(entry.id)
  expect(ui.inspection.trialStatus).toBe('ready')
})

it('uses the visible example on setup, dropping the parked visit only after acceptance', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.inspectEntry(ui.entryWindow.value!.timeline[0]!)
  await settle()
  ui.inspection.experiment({ ...ui.inspection.originalTrial!, massMg: 316 })
  await settle()
  ui.exitFlight('return')
  ui.launchExample('watchPerseids')
  await settle()
  ui.holdSettings(true)
  const draft = ui.observationSetup()
  expect(draft.observation).toEqual(exampleObservation('watchPerseids'))
  expect(draft.shower).toBe(perseidShower)
  const next = { ...draft, seed: 797 }
  ui.openMap(next)
  expect(ui.confirmation.value?.detail).toContain('Geminid experiment')
  ui.resolveConfirmation(false)
  expect(ui.example.value).toBe('watchPerseids')
  expect(ui.seed.value).toBe(ENTRY_SEED)
  ui.openMap(next)
  ui.resolveConfirmation(true)
  expect(ui.observationSetup()).toEqual(next)
  expect(ui.setupHasSavedWork.value).toBe(false)
  expect(ui.example.value).toBeNull()
  ui.holdSettings(false)
  ui.leaveExample()
  expect(ui.observationSetup()).toEqual(next)
})

it.each([
  [Date.UTC(2026, 3, 7, 5, 14, 10, 731), null, geminidShower],
  [examples.watch.observation.epochUtcMs, 'Geminids', geminidShower],
  [examples.watchPerseids.observation.epochUtcMs, 'Perseids', perseidShower],
] as const)(
  'starts the first frame at device UTC %i with seasonal Chicago and no guide',
  async (instant, season, shower) => {
    const ui = await startExploration(instant)
    expect(ui.observationSetup().observation.exploration).toEqual({
      name: 'Chicago',
      zone: 'America/Chicago',
      activity: 'seasonal',
    })
    expect(ui.featured.value).toBeNull()
    expect(ui.travel.season).toBe(season)
    expect(ui.travel.utcMs).toBe(instant)
    expect(ui.seed.value).toBe(ENTRY_SEED)
    expect(ui.adjustments.value).toEqual(naturalMeteors)
    expect(ui.minimumMg.value).toBe(shower.defaults.minimumMg)
    expect(ui.snapshot.value?.shower.id).toBe(shower.id)
    expect(capture(ui).opening.time).toEqual({ kind: 'absolute', utcMs: instant })
    const epoch = Math.floor(instant / 1000) * 1000
    expect(ui.scenery.id).toBe('open-sky')
    expect(ui.example.value).toBeNull()
    expect(ui.snapshot.value?.utcMs).toBe(epoch)
    expect(setView).toHaveBeenCalledTimes(1)
    expect(setView.mock.calls[0]![1]).toMatchObject({ utcMs: epoch })
    expect(ui.view).toEqual(initialView)
    expect(ui.playing.value).toBe(true)
    expect(ui.rate.value).toBe(1)
    expect(ui.entriesEnabled.value).toBe(false)
    expect(ui.inspection).toMatchObject({
      flightsEnabled: true,
      skyModel: 'empirical',
      paths: false,
      enhanced: false,
    })
    if (!season) expect(ui.entryWindow.value!.timeline).toEqual([])
    vi.advanceTimersByTime(2000)
    draw()
    expect(ui.travel.utcMs).toBe(instant + 2000)
    expect(ui.snapshot.value?.utcMs).toBe(epoch + 2000)
  },
)

it.each([
  ['watch', 7462],
  ['watchPerseids', 7000],
  ['moonlit', 7991],
] as const)(
  'pins the exact %s event beyond the live timeline and replays in place',
  async (id, peak) => {
    const app = await start()
    const opening = app.featured.value!
    expect(opening.opening).toBe(true)
    app.playing.value = false
    app.skip(120)
    const original = app.entryWindow.value!.utcMs
    app.launchExample(id)
    await settle()
    const target = app.featured.value!
    const guide = examples[id]
    expect(target).toMatchObject({ id, opening: false, entry: guide.target })
    expect(target).not.toBe(opening)
    expect(Math.round(target.peakMs - guide.observation.epochUtcMs)).toBe(peak)
    app.conditions.value = { ...app.conditions.value, moonlight: false, observerSeed: 8 }
    app.inspection.skySpectral = true
    app.inspection.enhanced = true
    app.allSky.value = true
    app.playing.value = false
    app.rate.value = 60
    Object.assign(app.view, { azimuth: 123, altitude: 34, fov: 15 })
    await nextTick()
    app.skip(180)
    const parked = app.entryWindow.value!.utcMs
    const setup = app.observationSetup()
    // The viewer turned to 123°. This must not steer the modeled observer.
    expect(setup.conditions.azimuthDeg).toBe(guide.observerAzimuthDeg)
    expect(setup.conditions.observerSeed).toBe(8)
    expect(setup.seed).toBe(guide.seed)
    expect(exampleEntry(app.entryWindow.value!.timeline, id)).toBeUndefined()
    expect(app.inspectFeatured(target)).toBe(true)
    expect(app.featured.value).toBeNull()
    expect(app.watchAgain(target)).toBe(false)
    expect(app.inspection.selected).toMatchObject(guide.target)
    expect(app.inspection.current).toBe('empirical')
    expect(app.inspection.utcMs).toBe(app.inspection.active!.peakMs)
    expect(app.inspection.utcMs).toBe(target.peakMs)
    expect(app.playing.value).toBe(false)
    app.exitFlight('return')
    expect(app.entryWindow.value!.utcMs).toBe(parked)
    expect(app.view).toEqual({ azimuth: 123, altitude: 34, fov: 15 })
    expect(app.rate.value).toBe(60)
    expect(app.playing.value).toBe(false)
    expect(app.featured.value).toBe(target)
    const revision = app.observationRevision.value
    const navigation = app.inspection.navigationRevision
    expect(app.watchAgain()).toBe(true)
    expect(app.inspection.navigationRevision).toBeGreaterThan(navigation)
    expect(app.observationRevision.value).toBe(revision)
    expect(app.view).toEqual(guide.view)
    expect(app.rate.value).toBe(1)
    expect(app.playing.value).toBe(true)
    expect(app.entryWindow.value!.utcMs).toBe(Math.floor(target.onsetMs - 3000))
    expect(app.allSky.value).toBe(true)
    expect(app.observationSetup()).toEqual(setup)
    await nextTick()
    vi.advanceTimersByTime(3000)
    draw()
    expect(app.entryWindow.value!.utcMs).toBe(Math.floor(target.onsetMs))
    app.leaveExample()
    expect(app.entryWindow.value!.utcMs).toBe(original)
    expect(app.featured.value).toBe(opening)
    expect(app.inspectFeatured(target)).toBe(false)
    expect(app.watchAgain(target)).toBe(false)
  },
)

it('exposes the pinned event only for compatible sky settings and the current visit', async () => {
  const app = await start()
  const opening = app.featured.value!
  const unavailable = () => {
    expect(app.featured.value).toBeNull()
    expect(app.watchAgain(opening)).toBe(false)
    expect(app.inspectFeatured(opening)).toBe(false)
  }
  app.seed.value++
  unavailable()
  app.seed.value = ENTRY_SEED
  app.minimumMg.value = 1000
  unavailable()
  app.minimumMg.value = 100
  expect(app.featured.value).toBe(opening)
  app.inspection.skyModel = 'thermal'
  unavailable()
  app.inspection.skyModel = 'empirical'
  app.inspection.flightsEnabled = false
  unavailable()
  app.inspection.flightsEnabled = true
  expect(app.featured.value).toBe(opening)
  app.launchExample('sky')
  app.inspection.flightsEnabled = true
  unavailable()
  app.launchExample('inspectPerseid')
  await settle()
  app.exitFlight('return')
  unavailable()
  app.leaveExample()
  expect(app.featured.value).toBe(opening)
  app.openMap(app.observationSetup())
  unavailable()
})

it('leaves an explicitly supplied observation unfeatured even at the opening coordinates', async () => {
  const app = await start(false, examples.watch)
  expect(app.featured.value).toBeNull()
  expect(app.watchAgain()).toBe(false)
  expect(app.inspectFeatured()).toBe(false)
})

it('preserves a saved experiment through featured replay and inspection', async () => {
  const app = await start()
  const other = app.entryWindow.value!.timeline[0]!
  app.inspectEntry(other)
  await settle()
  app.inspection.editSurface({ tiltDeg: 55 })
  app.exitFlight('return')
  expect(app.canRestore.value).toBe(true)
  expect(app.watchAgain()).toBe(true)
  expect(app.inspectFeatured()).toBe(true)
  await settle()
  expect(app.inspection.selected).toMatchObject(examples.watch.target)
  app.exitFlight('return')
  expect(app.confirmation.value).toBeNull()
  expect(app.canRestore.value).toBe(true)
  app.restoreExperiment()
  await settle()
  expect(app.inspection.selected!.id).toBe(other.id)
  expect(app.inspection.appearance.surface.tiltDeg).toBe(55)
})

it('compares a single moonlit Geminid under two skies while preserving the original observation', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.rate.value = 5
  ui.view.azimuth = 107
  const saved = { ...defaultConditions, moonlight: false, azimuthDeg: 151, skyMag: 19 }
  ui.conditions.value = saved
  await nextTick()
  ui.skip(20)
  const parked = ui.snapshot.value!.utcMs
  ui.launchExample('moonlit')
  await settle()
  expect(ui.exampleStatus.value).toBe('ready')
  const { site, utcMs } = ui.snapshot.value!
  expect(utcMs).toBe(Date.UTC(2024, 11, 14, 8, 6))
  expect(site).toEqual(exampleObservation('watch').site)
  expect(ui.optics.value!.moon.fraction).toBeCloseTo(0.9827, 4)
  expect(ui.view).toEqual({ azimuth: 261, altitude: 40, fov: 42 })
  expect(ui.playing.value).toBe(true)
  expect(ui.rate.value).toBe(1)
  expect(ui.inspection).toMatchObject({
    flightsEnabled: true,
    inspecting: false,
    skyModel: 'empirical',
    enhanced: false,
    paths: false,
  })
  expect(ui.entriesEnabled.value).toBe(false)
  expect(ui.seed.value).toBe(837294)
  expect(ui.minimumMg.value).toBe(0.2)
  expect(ui.conditions.value).toMatchObject({
    skyMag: 21.7,
    extinction: 0.2,
    observerSeed: 1,
    azimuthDeg: 265,
    moonlight: true,
  })
  const entry = exampleEntry(ui.entryWindow.value!.timeline, 'moonlit')!
  expect(entry.massMg).toBeCloseTo(52.5545, 4)
  const flight = createFlightQuery(site, ui.seed.value)(utcMs, utcMs + 10_000).find(
    (f) => f.entry.id === entry.id,
  )!
  const observer = flightObserver(site)
  const blocked = obstructionFor(maskFixture(ui.scenery.id))
  for (const [moonlight, probability, skyMag, seen] of [
    [true, 0.345437, 17.1174, false],
    [false, 0.714266, 21.2706, true],
  ] as const) {
    const env = environmentAtPeak(flight, site, { ...ui.conditions.value, moonlight })
    const result = assessFlight(flight, observer, env, blocked)
    expect(result.receivedMag).toBeCloseTo(1.7157, 4)
    expect(Math.round(result.receivedMs - utcMs)).toBe(7991)
    expect(env.sample(observer.measure(flight, result.receivedMs)).skyMag).toBeCloseTo(skyMag, 3)
    expect(result.referenceProbability).toBeCloseTo(probability, 5)
    expect(result.seen).toBe(seen)
  }
  ui.launchExample('watch')
  await settle()
  expect(ui.conditions.value.azimuthDeg).toBe(defaultConditions.azimuthDeg)
  expect(ui.view).toEqual(exampleView)
  ui.leaveExample()
  await settle()
  expect(ui.snapshot.value?.utcMs).toBe(parked)
  expect(ui.conditions.value).toEqual(saved)
  expect(ui.playing.value).toBe(false)
  expect(ui.rate.value).toBe(5)
  expect(ui.view.azimuth).toBe(107)
})

it('temporarily hides both meteor layers or visits the original demo without losing the sky', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.view.azimuth = 135
  ui.conditions.value = { ...defaultConditions, skyMag: 17 }
  await nextTick()
  ui.skip(40)
  const saved = ui.snapshot.value?.utcMs
  ui.launchExample('sky')
  await settle()
  expect(ui.exampleStatus.value).toBe('ready')
  expect(ui.snapshot.value?.utcMs).toBe(exampleObservation('watch').epochUtcMs)
  expect(ui.entriesEnabled.value).toBe(false)
  expect(ui.inspection.flightsEnabled).toBe(false)
  expect(ui.entryWindow.value).toBeNull()
  ui.launchExample('demo')
  await settle()
  expect(ui.snapshot.value).toBeNull()
  expect(ui.playing.value).toBe(true)
  expect(ui.rate.value).toBe(1)
  expect(ui.seconds.value).toBe(0)
  expect(ui.captureScenario()).toMatchObject({ ok: false, reason: 'demo' })
  ui.leaveExample()
  await settle()
  expect(ui.example.value).toBeNull()
  expect(ui.snapshot.value?.utcMs).toBe(saved)
  expect(ui.view.azimuth).toBe(135)
  expect(ui.conditions.value.skyMag).toBe(17)
  expect(ui.inspection.flightsEnabled).toBe(true)
  expect(ui.playing.value).toBe(false)
})

it('centers the Galactic origin from Chile with both meteor layers, Sun and Moon out of view', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.rate.value = 5
  ui.conditions.value = { ...defaultConditions, skyMag: 17 }
  await nextTick()
  ui.launchExample('galaxy')
  await settle()
  const sky = ui.snapshot.value!
  expect(ui.exampleStatus.value).toBe('ready')
  expect(sky.utcMs).toBe(Date.UTC(2026, 6, 14))
  expect(sky.site).toEqual({ latitudeDeg: -30, longitudeDeg: -70, elevationM: 1800 })
  expect(ui.view).toEqual({ azimuth: 100, altitude: 51, fov: 72 })
  const center = enuToHorizontal(sky.galacticToEnu[0])
  expect(Math.abs(center.azimuthDeg - ui.view.azimuth)).toBeLessThan(0.2)
  expect(Math.abs(center.altitudeDeg - ui.view.altitude)).toBeLessThan(0.2)
  expect(sky.sun.altitudeDeg).toBeLessThan(-18)
  expect(ui.optics.value!.moon.altitudeDeg).toBeLessThan(0)
  expect(ui.optics.value!.zenith.skyMag).toBeCloseTo(21.7)
  expect(ui.playing.value).toBe(true)
  expect(ui.rate.value).toBe(1)
  expect(ui.entriesEnabled.value).toBe(false)
  expect(ui.inspection.flightsEnabled).toBe(false)
  expect(ui.entryWindow.value).toBeNull()
  expect(ui.marker.value).toBeNull()
  ui.leaveExample()
  await settle()
  expect(ui.snapshot.value?.site).toEqual(exampleObservation('watch').site)
  expect(ui.rate.value).toBe(5)
  expect(ui.playing.value).toBe(false)
  expect(ui.conditions.value.skyMag).toBe(17)
})

it('watches the seeded event in real time and returns to the demo after switching examples', async () => {
  const ui = await start(true)
  expect(ui.featured.value).toBeNull()
  expect(setView.mock.calls[0]![1]).toBeNull()
  ui.playing.value = false
  ui.view.azimuth = 42
  ui.rate.value = 5
  await nextTick()
  ui.skip(12)
  ui.launchExample('watch')
  await settle()
  expect(ui.exampleStatus.value).toBe('ready')
  expect(ui.view).toEqual(exampleView)
  expect(ui.playing.value).toBe(true)
  expect(ui.rate.value).toBe(1)
  expect(ui.inspection.skyModel).toBe('empirical')
  expect(ui.snapshot.value?.utcMs).toBe(Date.UTC(2026, 11, 14, 8, 1, 20))
  ui.launchExample('inspect')
  await settle()
  expect(Math.floor(ui.inspection.utcMs)).toBe(Date.UTC(2026, 11, 14, 8, 1, 27, 711))
  expect(ui.playing.value).toBe(false)
  ui.launchExample('fireball')
  await settle()
  expect(ui.exampleStatus.value).toBe('ready')
  expect(ui.inspection.trial?.massMg).toBe(1e6)
  expect(ui.inspection.appearance.illumination.mode).toBe('physical')
  expect(ui.inspection.appearance.surface.mode).toBe('both')
  expect(ui.inspection.appearanceSlot).toBe('A')
  expect(ui.inspection.appearanceB).toEqual({
    ...ui.inspection.appearanceA,
    illumination: { ...ui.inspection.appearanceA.illumination, mode: 'off' },
  })
  expect(Math.floor(ui.inspection.utcMs)).toBe(Date.UTC(2026, 11, 14, 8, 1, 28, 297))
  expect(ui.view.fov).toBe(72)
  ui.launchExample('train')
  await settle()
  expect(ui.inspection.trainMode).toBe(true)
  expect(ui.inspection.structure).toBe('erosion')
  expect(ui.inspection.utcMs - ui.inspection.thermal!.endMs).toBe(60000)
  expect(ui.inspection.trainSample?.centroid).toBeTruthy()
  ui.leaveExample()
  await settle()
  expect(ui.snapshot.value).toBeNull()
  expect(ui.seconds.value).toBe(12)
  expect(ui.view.azimuth).toBe(42)
  expect(ui.rate.value).toBe(5)
  expect(ui.featured.value).toBeNull()
  expect(ui.playing.value).toBe(false)
  expect(ui.inspection.inspecting).toBe(false)
})

it('isolates an edited example from the previous observation and its last experiment', async () => {
  const ui = await start()
  ui.playing.value = false
  ui.openMap({
    ...ui.observationSetup(),
    observation: exampleObservation('inspect'),
    entries: true,
    flights: true,
  })
  ui.conditions.value = { ...defaultConditions, skyMag: 18 }
  ui.minimumMg.value = 1
  ui.allSky.value = true
  ui.inspection.enhanced = true
  ui.inspection.skySpectral = true
  ui.inspection.skyOptics = 'reference'
  ui.view.azimuth = 210
  ui.skip(2)
  const at = ui.snapshot.value?.utcMs
  ui.inspectEntry(ui.entryWindow.value!.timeline[0]!)
  await settle()
  ui.inspection.experiment({ ...ui.inspection.originalTrial!, massMg: 316 })
  await settle()
  const mass = ui.inspection.trial!.massMg
  ui.exitFlight('return')
  expect(ui.canRestore.value).toBe(true)
  ui.launchExample('fireball')
  await settle()
  expect(ui.canRestore.value).toBe(false)
  const guided = capture(ui)
  expect(guided.sky).toMatchObject({
    model: 'thermal',
    minimumMg: 0.2,
    conditions: defaultConditions,
  })
  expect(guided.presentation).toMatchObject({ entries: false, enhanced: false, spectral: false })
  expect(guided.opening.view).toEqual(exampleView)
  ui.exitFlight('return')
  expect(capture(ui)).toStrictEqual(guided)
  // A generated example without user changes has no new work to save.
  expect(ui.canRestore.value).toBe(false)
  ui.leaveExample()
  await settle()
  expect(ui.snapshot.value?.utcMs).toBe(at)
  expect(ui.view.azimuth).toBe(210)
  expect(ui.entriesEnabled.value).toBe(true)
  expect(ui.allSky.value).toBe(true)
  expect(ui.inspection.enhanced).toBe(true)
  expect(ui.inspection.skySpectral).toBe(true)
  expect(ui.inspection.skyOptics).toBe('reference')
  expect(ui.minimumMg.value).toBe(1)
  expect(ui.conditions.value.skyMag).toBe(18)
  ui.restoreExperiment()
  await settle()
  expect(ui.inspection.active?.experiment?.massMg).toBe(mass)
})

it('retries failed launches and ignores late solutions after exit or an explicit seek', async () => {
  const ui = await start()
  ui.launchExample('fireball')
  expect(ui.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
  await settle('experiment')
  expect(ui.exampleStatus.value).toBe('failed')
  expect(ui.captureScenario()).toMatchObject({ ok: false, reason: 'transition' })
  ui.retryExample()
  await settle()
  expect(ui.exampleStatus.value).toBe('ready')
  expect(capture(ui).sky.model).toBe('thermal')
  ui.launchExample('train')
  expect(jobs.length).toBeGreaterThan(0)
  ui.leaveExample()
  await settle()
  expect(ui.exampleStatus.value).toBe('idle')
  expect(ui.inspection.trainMode).toBe(false)
  ui.launchExample('fireball')
  const at = ui.inspection.start + 500
  ui.seekFlight(at)
  await settle()
  expect(ui.inspection.utcMs).toBe(at)
  expect(ui.inspection.appearance.illumination.mode).toBe('off')
})

it.each([
  ['split', 'experiment', 1150.932, 349.283235, 43.570224, 2915.224],
  ['erosion', 'thermal', 1018, 349.123039, 45.427628, 767.249],
] as const)(
  'opens %s on its leading ray and compares matching exposures',
  async (id, model, offset, azimuth, altitude, power) => {
    const app = await start()
    const ui = app.inspection
    app.playing.value = false
    app.view.azimuth = 22
    app.skip(40)
    const before = app.snapshot.value!.utcMs
    ui.enhanced = ui.paths = true
    app.launchExample(id)
    await settle()
    expect(app.exampleStatus.value).toBe('ready')
    expect(app.playing.value).toBe(false)
    expect(ui).toMatchObject({
      panel: 'appearance',
      appearanceTab: 'inspect',
      appearanceSlot: 'A',
      current: model,
      paths: false,
      enhanced: false,
      follow: false,
    })
    expect(ui.utcMs - ui.selected!.utcMs).toBeCloseTo(offset, 3)
    expect(ui.active!.sample(ui.utcMs)!.opticalW).toBeCloseTo(power, 3)
    if (id === 'split') {
      expect(ui.utcMs).toBe(ui.active!.peakMs)
      expect(ui.trialBreakup).toMatchObject({ mode: 'split', trigger: 'time', threshold: 1.15 })
      expect(ui.skyBreakup).toBeNull()
    } else {
      expect(ui.skyBreakup?.mode).toBe('erosion')
      expect(ui.trial).toBeNull()
    }
    expect(app.view.fov).toBe(1)
    expect(app.view.azimuth).toBeCloseTo(azimuth, 5)
    expect(app.view.altitude).toBeCloseTo(altitude, 5)
    const view = { ...app.view }
    const at = ui.utcMs
    const fixed = ui.appearance
    expect(fixed.exposure).toMatchObject({ shutterMs: 16, taper: false, tracking: false, wake: 0 })
    ui.appearanceSlot = 'B'
    await settle()
    expect(ui.appearance).toEqual({ ...fixed, exposure: { ...fixed.exposure, tracking: true } })
    expect(ui.utcMs).toBe(at)
    expect(app.view).toEqual(view)
    // Automatic settings and changing slots alone are never unsaved edits.
    app.protectExample(() => app.leaveExample())
    await settle()
    expect(app.confirmation.value).toBeNull()
    expect(app.example.value).toBeNull()
    expect(app.snapshot.value!.utcMs).toBe(before)
    expect(app.view.azimuth).toBe(22)
    expect(ui).toMatchObject({ inspecting: false, paths: true, enhanced: true })
  },
)

it.each([
  ['split', 'experiment'],
  ['erosion', 'thermal'],
] as const)('retries %s without opening Measure on a failed calculation', async (id, model) => {
  const app = await start()
  app.launchExample(id)
  await settle(model)
  expect(app.exampleStatus.value).toBe('failed')
  expect(app.inspection.panel).toBeNull()
  app.retryExample()
  await settle()
  expect(app.exampleStatus.value).toBe('ready')
  expect(app.inspection.current).toBe(model)
  expect(app.inspection.panel).toBe('appearance')
})

it('ignores a delayed split after leaving and a delayed erosion after seeking', async () => {
  const app = await start()
  app.launchExample('split')
  await nextTick()
  vi.runAllTimers()
  while (jobs[0]?.job.model !== 'experiment' && jobs.length) jobs.shift()!.reply()
  expect(jobs[0]?.job.model).toBe('experiment')
  app.leaveExample()
  await settle()
  expect(app.exampleStatus.value).toBe('idle')
  expect(app.inspection.inspecting).toBe(false)
  expect(app.view).toEqual(exampleView)
  app.launchExample('erosion')
  const at = app.inspection.start + 500
  app.seekFlight(at)
  await settle()
  expect(app.inspection.utcMs).toBe(at)
  expect(app.inspection.panel).toBeNull()
  expect(app.view.fov).toBe(30)
})

it('keeps a manual 1 kg trial local to the active appearance', async () => {
  const app = await start()
  app.launchExample('inspect')
  await settle()
  const ui = app.inspection
  ui.appearanceSlot = 'B'
  ui.editExposure({ shutterMs: 83 })
  ui.editFlash({ mode: 'inspect', gain: 10 })
  const other = ui.appearanceB
  ui.appearanceSlot = 'A'
  ui.panel = 'illumination'
  ui.illuminationTab = 'sky'
  app.tryFireball()
  await settle()
  expect(ui.thermal?.model).toBe('experiment')
  expect(ui.appearance.illumination.mode).toBe('physical')
  expect(ui.appearance.surface.mode).toBe('sky')
  expect(ui.appearanceB).toBe(other)
})

it('keeps lighting independent of the camera and clears it after the selected shutter', async () => {
  const app = await start()
  app.launchExample('fireball')
  await settle()
  const ui = app.inspection
  const flight = ui.thermal!
  const peak = flight.peakMs
  app.seekFlight(peak)
  const field = ui.flashField!.rgba.slice()
  app.view.azimuth = (app.view.azimuth + 180) % 360
  app.seekFlight(peak)
  expect(ui.flashField!.rgba).toEqual(field)
  ui.appearanceSlot = 'B'
  app.seekFlight(peak)
  expect(ui.flashActive).toBe(false)
  expect(ui.flashField).toBeNull()
  ui.appearanceSlot = 'A'
  for (const ms of [16, 50, 120]) {
    ui.editExposure({ shutterMs: ms })
    app.seekFlight(flight.endMs + ms - 5)
    expect(ui.flashActive).toBe(true)
    app.seekFlight(flight.endMs + ms)
    expect(ui.flashActive).toBe(false)
    expect(ui.flashField).toBeNull()
  }
  app.conditions.value = { ...app.conditions.value, extinction: 0 }
  app.seekFlight(peak)
  expect(ui.flashField).toBeNull()
  expect(ui.flashActive).toBe(true)
})

it('a pending manual fireball stays available without reframing a different tool', async () => {
  const ui = await start()
  ui.launchExample('inspect')
  await settle()
  ui.inspection.panel = 'illumination'
  const before = { ...ui.view }
  const instant = ui.inspection.utcMs
  ui.tryFireball()
  ui.inspection.panel = 'emission'
  await settle()
  expect(ui.inspection.trialStatus).toBe('ready')
  expect(ui.inspection.panel).toBe('emission')
  expect(ui.inspection.utcMs).toBe(instant)
  expect(ui.view).toEqual(before)
  expect(ui.inspection.appearance.illumination.mode).toBe('off')
})

it('resetting one experiment clears all local domains and preserves a different saved meteor', async () => {
  const app = await start()
  app.playing.value = false
  app.openMap({
    ...app.observationSetup(),
    observation: exampleObservation('inspect'),
    entries: false,
    flights: true,
    model: 'thermal',
  })
  const ui = app.inspection
  const [first, second] = app.entryWindow.value!.timeline
  app.inspectEntry(first!, true)
  await settle()
  ui.editSurface({ tiltDeg: 45 })
  ui.editBreakup(null)
  await settle()
  app.inspectEntry(second!, true)
  await settle()
  expect(app.canRestore.value).toBe(true)
  ui.setSource(true)
  ui.editFlash({ mode: 'physical' })
  ui.appearanceSlot = 'B'
  ui.editExposure({ shutterMs: 16 })
  ui.editSurface({ tiltDeg: 45 })
  ui.trainEnabled = true
  ui.editTrain({ afterglow: 0 })
  ui.trainZoom = true
  ui.editBreakup(null)
  await settle()
  const utc = ui.utcMs
  ui.resetTrial()
  await settle()
  expect(ui.selected?.id).toBe(second!.id)
  expect(ui.trial).toBeNull()
  expect(ui.current).toBe('thermal')
  expect(ui.spectral).toBe(false)
  expect(ui.useMaterial).toBe(false)
  expect(ui.appearanceSlot).toBe('A')
  expect(ui.appearanceA).toEqual(ui.skyAppearance)
  expect(ui.appearanceB.surface).toEqual(ui.skyAppearance.surface)
  expect(ui.appearanceB.exposure.shutterMs).not.toBe(16)
  expect(ui.trainEnabled).toBe(false)
  expect(ui.trainSettings.afterglow).not.toBe(0)
  expect(ui.trainZoom).toBe(false)
  expect(ui.utcMs).toBeCloseTo(Math.min(utc, ui.stop), 2)
  expect(app.canRestore.value).toBe(true)
  app.restoreExperiment()
  await settle()
  expect(ui.selected?.id).toBe(first!.id)
  expect(ui.appearance.surface.tiltDeg).toBe(45)
})

it('manual motion and seeking supersede delayed inspection and restoration', async () => {
  const app = await start()
  app.playing.value = false
  app.openMap({
    ...app.observationSetup(),
    observation: exampleObservation('inspect'),
    entries: false,
    flights: true,
    model: 'thermal',
  })
  const ui = app.inspection
  const entry = app.entryWindow.value!.timeline[0]!
  app.inspectEntry(entry, true)
  app.userNavigation()
  app.view.azimuth = 321
  await settle()
  expect(app.view.azimuth).toBe(321)
  expect(ui.utcMs).toBeCloseTo(entry.utcMs, 2)
  ui.experiment({ ...ui.originalTrial!, massMg: 316 })
  await settle()
  app.exitFlight('return')
  app.restoreExperiment()
  app.seekFlight(ui.start + 100)
  app.view.azimuth = 21
  await settle()
  expect(app.view.azimuth).toBe(21)
  expect(ui.utcMs).toBeCloseTo(ui.start + 100, 2)
})

it('only substantive edits can replace saved work, and cancellation does not mutate either meteor', async () => {
  const app = await start()
  app.playing.value = false
  app.openMap({
    ...app.observationSetup(),
    observation: exampleObservation('inspect'),
    entries: false,
    flights: true,
    model: 'thermal',
  })
  const ui = app.inspection
  const [first, second] = app.entryWindow.value!.timeline
  app.inspectEntry(first!, true)
  await settle()
  ui.editFlash({ mode: 'physical' })
  app.inspectEntry(second!, true)
  await settle()
  expect(app.canRestore.value).toBe(true)
  ui.appearanceSlot = 'B'
  ui.trainTab = 'measure'
  app.view.azimuth = 28
  app.seekFlight(ui.start)
  app.exitFlight('return')
  expect(app.confirmation.value).toBeNull()
  app.inspectEntry(second!, true)
  await settle()
  ui.editSurface({ tiltDeg: 55 })
  app.exitFlight('return')
  expect(app.confirmation.value?.action).toBe('Replace saved experiment')
  const stamp = (ms: number) => new Date(ms).toISOString().slice(11, 23)
  expect(app.confirmation.value?.detail).toContain(stamp(first!.utcMs))
  expect(app.confirmation.value?.detail).toContain(stamp(second!.utcMs))
  const firstLabel = app.restoreLabel.value
  expect(firstLabel).toContain(stamp(first!.utcMs))
  app.resolveConfirmation(false)
  expect(app.restoreLabel.value).toBe(firstLabel)
  expect(ui.inspecting).toBe(true)
  expect(ui.selected?.id).toBe(second!.id)
  expect(ui.appearance.surface.tiltDeg).toBe(55)
  app.exitFlight('return')
  app.resolveConfirmation(true)
  expect(ui.inspecting).toBe(false)
  expect(app.restoreLabel.value).toContain(stamp(second!.utcMs))
  app.restoreExperiment()
  await settle()
  expect(ui.selected?.id).toBe(second!.id)
  expect(app.restoreLabel.value).toBe('')
})

it('keeps a whole-flight assessment across studies and refreshes it when its inputs change', async () => {
  const app = await start()
  expect(app.readFlightAssessment()).toBeNull()
  app.launchExample('inspect')
  await settle()
  const initial = app.readFlightAssessment()
  expect(initial).not.toBeNull()
  app.beginTrain()
  await settle()
  app.leaveTrain()
  await settle()
  app.beginRecovery()
  await settle()
  app.leaveRecovery()
  await settle()
  app.view.azimuth = 123
  app.seekFlight(app.inspection.start)
  expect(app.readFlightAssessment()).toBe(initial)

  app.conditions.value = { ...app.conditions.value, extinction: 0.8 }
  const dimmed = app.readFlightAssessment()
  expect(dimmed!.receivedMag).toBeGreaterThan(initial!.receivedMag)
  app.terrain.value = maskFixture('mountain-valley')
  const valley = app.readFlightAssessment()
  expect(valley).not.toBe(dimmed)
  app.inspection.activate('empirical')
  const empirical = app.readFlightAssessment()
  expect(empirical).not.toBeNull()
  expect(empirical).not.toBe(valley)
  app.leaveExample()
  await settle()
  expect(app.readFlightAssessment()).toBeNull()
})
