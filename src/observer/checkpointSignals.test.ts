import { afterEach, assert, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { watchCheckpointEdits } from './checkpointSignals'
import { exampleEntry, splitExampleBreakup } from './examples'
import { beforeMount, draw, settle, start } from './observerTestHarness'

type Observer = Awaited<ReturnType<typeof start>>

function listen(app: Observer) {
  const edit = vi.fn()
  const progress = vi.fn()
  const { flush, stop } = watchCheckpointEdits(app, edit, progress)
  return { edit, progress, flush, stop }
}

afterEach(() => vi.restoreAllMocks())

it('ignores startup, passive sky playback, camera changes, and the elapsed-time demo', async () => {
  const { ui, initialize } = beforeMount()
  const { edit, progress, stop } = listen(ui)
  await initialize()
  await nextTick()
  const read = vi.spyOn(ui.nav, 'save')
  for (let i = 0; i < 100; i++) {
    vi.advanceTimersByTime(125)
    ui.view.azimuth = i
    draw()
    await nextTick()
  }
  expect(read).not.toHaveBeenCalled()
  ui.launchExample('demo')
  await settle()
  ui.conditions.value = { ...ui.conditions.value, skyMag: 20 }
  await nextTick()
  expect(edit).not.toHaveBeenCalled()
  expect(progress).not.toHaveBeenCalled()
  stop()
})

it('batches meaningful changes, supports same-tick page hiding and stops observing on disposal', async () => {
  const app = await start()
  const { edit, progress, flush, stop } = listen(app)
  app.seed.value++
  app.minimumMg.value = 100
  app.conditions.value = { ...app.conditions.value, skyMag: 20 }
  expect(edit).not.toHaveBeenCalled()
  flush()
  flush()
  await nextTick()
  expect(edit).toHaveBeenCalledOnce()
  app.conditions.value = { ...app.conditions.value }
  await nextTick()
  expect(edit).toHaveBeenCalledOnce()
  app.stars.milkyWay = !app.stars.milkyWay
  app.stars.twinkling = false
  app.stars.planets = false
  app.stars.appearance = 'detailed'
  app.scenery.setGrassMotion(true)
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(2)
  app.inspection.paths = true
  app.inspection.enhanced = true
  app.inspection.skySpectral = true
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(3)
  stop()
  app.seed.value++
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(3)
  expect(progress).not.toHaveBeenCalled()
})

it('keeps activation and reconstruction quiet, then recognizes the first new edit', async () => {
  const app = await start()
  const saved = await app.captureWorkspace()
  assert(saved.ok)
  const { edit, progress, stop } = listen(app)
  expect(await app.activateScenario(saved.snapshot.scenario)).toMatchObject({ ok: true })
  expect(await app.restoreWorkspace(saved.snapshot)).toMatchObject({ ok: true })
  await nextTick()
  expect(edit).not.toHaveBeenCalled()
  expect(progress).not.toHaveBeenCalled()
  app.inspection.skyModel = 'classical'
  await nextTick()
  expect(edit).toHaveBeenCalledOnce()
  stop()
})

it('starts no work for guided examples, inspector defaults or swapping previously edited entries', async () => {
  const app = await start()
  const { edit, progress, stop } = listen(app)
  for (const id of ['watchPerseids', 'split', 'erosion', 'fireball', 'train', 'inspect'] as const) {
    app.launchExample(id)
    await settle()
    expect(app.exampleStatus.value).toBe('ready')
    expect(edit).not.toHaveBeenCalled()
  }
  const ui = app.inspection
  ui.experiment({ ...ui.originalTrial!, massMg: 316 })
  await settle()
  expect(edit).toHaveBeenCalledOnce()
  app.leaveExample()
  await nextTick()
  app.playing.value = false
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  await settle()
  ui.experiment({ ...ui.originalTrial!, massMg: 200 })
  await settle()
  expect(edit).toHaveBeenCalledTimes(2)
  app.exitFlight('return')
  await nextTick()
  // Opening the same crossing via the timeline first does not turn the
  // restored trial into another deliberate edit.
  app.inspectEntry(exampleEntry(app.entryWindow.value!.timeline)!)
  await settle()
  expect(ui.trial).toBeNull()
  progress.mockClear()
  app.restoreExperiment()
  await settle()
  expect(ui.trial?.massMg).toBe(200)
  expect(edit).toHaveBeenCalledTimes(2)
  expect(progress).toHaveBeenCalled()
  stop()
})

it('distinguishes navigation, exposure, composition, breakup and pinned probes', async () => {
  const app = await start()
  const ui = app.inspection
  const { edit, progress, stop } = listen(app)
  app.nav.guides.names = true
  app.allSky.value = true
  await nextTick()
  expect(progress).toHaveBeenCalledOnce()
  app.launchExample('inspect')
  await settle()
  ui.compare = true
  ui.panel = 'emission'
  ui.emissionTab = 'composition'
  ui.appearanceSlot = 'B'
  ui.graphProbe = { azimuthDeg: 90, altitudeDeg: 40 }
  await nextTick()
  expect(edit).not.toHaveBeenCalled()
  ui.editExposure({ shutterMs: 66 })
  await nextTick()
  expect(edit).toHaveBeenCalledOnce()
  ui.compositionSettings = {
    ...ui.compositionSettings,
    preferences: { ...ui.compositionSettings.preferences, iron: 2 },
  }
  ui.setSource(true)
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(2)
  ui.pinnedProbe = ui.graphProbe
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(3)
  ui.editBreakup(splitExampleBreakup)
  await settle()
  expect(edit).toHaveBeenCalledTimes(4)
  stop()
})

it.each(['Flight', 'Train', 'Recovery'])(
  'never reads editor signals per frame in %s',
  async (kind) => {
    const app = await start()
    app.launchExample('inspect')
    await settle()
    if (kind === 'Train') app.beginTrain()
    if (kind === 'Recovery') app.beginRecovery()
    app.playing.value = true
    app.rate.value = kind === 'Flight' ? 0.05 : 1
    await settle()
    const reads = vi.spyOn(app.inspection, 'successfulInputs')
    const { edit, progress, stop } = listen(app)
    const utc = app.inspection.utcMs
    const before = reads.mock.calls.length
    for (let i = 0; i < 120; i++) {
      vi.advanceTimersByTime(16)
      draw()
      await nextTick()
    }
    expect(app.inspection.utcMs).toBeGreaterThan(utc)
    expect(reads.mock.calls).toHaveLength(before)
    expect(edit).not.toHaveBeenCalled()
    expect(progress).not.toHaveBeenCalled()
    stop()
  },
)

it('tracks retained study inputs but excludes initial defaults, chart choices and the active slot', async () => {
  const app = await start()
  app.launchExample('inspect')
  await settle()
  const { edit, progress, stop } = listen(app)
  app.beginTrain()
  await nextTick()
  app.inspection.trainTab = 'evolution'
  await nextTick()
  expect(progress).toHaveBeenCalled()
  expect(edit).not.toHaveBeenCalled()
  app.inspection.editTrain({ diffusivity: 90 })
  await nextTick()
  app.leaveTrain()
  await nextTick()
  app.beginRecovery()
  await nextTick()
  app.switchObserver('B')
  app.recovery.metric = 'margin'
  await nextTick()
  expect(edit).toHaveBeenCalledOnce()
  app.recovery.edit({ strength: 2 })
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(2)
  // Copy modifies only the inactive observer while the study is already dirty.
  app.recovery.copy()
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(3)
  app.recovery.target = { hip: null, magnitude: 4 }
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(4)
  app.leaveRecovery()
  await nextTick()
  app.beginRecovery()
  await nextTick()
  expect(edit).toHaveBeenCalledTimes(4)
  stop()
})
