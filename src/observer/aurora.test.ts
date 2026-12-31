import { expect, it } from 'vitest'
import { capture, start, settle } from './observerTestHarness'
import { buildAurora } from '../simulation/aurora/curtains'
import { locateAurora } from './useAurora'
import { changedSky } from './scenarioLinks'
import { watchCheckpointEdits } from './checkpointSignals'

it('uses the new editor values on first use, preset changes and reset', async () => {
  const app = await start()
  const editor = app.auroraUI
  const initial = editor.config
  expect(initial).toMatchObject({
    enabled: false,
    preset: 'curtain',
    bands: 2,
    coverage: 0.7,
    activity: 1.5,
    motion: 1.3,
    inclinationDeg: 13,
    baseKm: 133,
    folds: 0.7,
    foldScale: 1.3,
    variation: 1.5,
    drift: 1.5,
    waves: 1.5,
    rays: 0.2,
    definition: 0.2,
    saturation: 1.15,
    glow: 1.5,
    brightness: 0.9,
  })
  editor.select('active')
  expect(editor.config).toMatchObject({ bands: 3, coverage: 0.7, motion: 1.3 })
  editor.select('curtain')
  editor.patch({ motion: 0, bands: 4, coverage: 1, glow: 0 })
  editor.reset()
  expect(editor.config).toEqual({ ...initial, enabled: true })
  expect(editor.modified).toBe(false)
})

it('starts unconfigured, supports live placement and keeps quality local across visits', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const original = capture(app)
  const editor = app.auroraUI
  expect(original).not.toHaveProperty('aurora')
  let edits = 0
  const watcher = watchCheckpointEdits(
    app,
    () => edits++,
    () => {},
  )
  editor.select('creative')
  await settle()
  expect(edits).toBe(1)
  const enabled = capture(app)
  expect(enabled.formatVersion).toBe(8)
  expect(enabled.sky.lunarEclipses).toBe(1)
  expect(enabled.sky.atmosphere).toBe(2)
  expect(enabled.aurora?.placement.kind).toBe('creative')
  expect(enabled.sky).toEqual(original.sky)
  expect(enabled.opening).toEqual(original.opening)
  expect(changedSky(app.links.current.value, enabled)).toBe(true)
  const before = app.observing.value
  editor.quality = 'low'
  await settle()
  expect(edits).toBe(1)
  expect(capture(app)).toEqual(enabled)
  editor.patch({ glow: 1.4, primaryColor: '#0000ff', palette: 'custom' })
  expect(app.observing.value).toBe(before)
  const tinted = capture(app)
  expect(tinted.aurora).not.toEqual(enabled.aurora)
  editor.patch({ brightness: 1.7 })
  expect(app.observing.value).not.toBe(before)
  const customized = capture(app)
  app.launchExample('galaxy')
  await settle()
  expect(capture(app)).not.toHaveProperty('aurora')
  app.leaveExample()
  await settle()
  expect(capture(app).aurora).toEqual(customized.aurora)
  editor.patch({ enabled: false })
  expect(app.observing.value).toEqual({ ...app.conditions.value, atmosphere: 2, lunarEclipses: 1 })
  expect(capture(app).aurora?.seed).toBe(customized.aurora?.seed)
  editor.patch({ enabled: true })
  expect(capture(app).aurora).toEqual(customized.aurora)
  watcher.stop()
})

it('freezes at the edited instant, and changes the independent speeds without phase jumps', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const editor = app.auroraUI
  editor.place()
  const shot = () => {
    const sky = capture(app)
    const t = sky.opening.time
    if (t.kind !== 'absolute') throw Error('Expected absolute time')
    return buildAurora(editor.science!, sky.sky.site, t.utcMs).strips[0]![255]!
  }
  const before = shot()
  editor.patch({ motion: 0 })
  app.skip(1000)
  await settle()
  expect(shot()).toEqual(before)
  editor.patch({ motion: 1.2 })
  expect(shot()).toEqual(before)
  editor.patch({ waves: 0.75, drift: 1.25, pulses: 0.5 })
  const changed = shot()
  expect(changed.bottom.x).toBeCloseTo(before.bottom.x, 5)
  expect(changed.green).toBeCloseTo(before.green, 6)
  app.skip(12)
  await settle()
  expect(shot()).not.toEqual(before)
})

it('finds only unobstructed regions, preserves the creative anchor and resets the preset independently', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const editor = app.auroraUI
  editor.place()
  const target = editor.read().target
  expect(target).not.toBeNull()
  expect(locateAurora(app.optics.value!, app.optics.value!.sky.utcMs, () => true).status).toContain(
    'landscape',
  )
  editor.find()
  expect(app.view.azimuth).toBe(target!.azimuthDeg)
  const placement = editor.config.placement
  if (placement.kind !== 'creative') throw Error('Missing creative placement')
  editor.patch({ coverage: 0.3, placement: { ...placement, distanceKm: 180 } })
  expect(editor.modified).toBe(true)
  editor.reset()
  expect(editor.config.placement).toMatchObject({
    anchor: placement.anchor,
    bearingDeg: placement.bearingDeg,
  })
  expect(editor.modified).toBe(false)
})

it('offers a creative placement only for an out-of-sight oval and leaves its settings untouched', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  const editor = app.auroraUI
  expect(editor.outsideOval).toBe(false)
  editor.patch({ enabled: true })
  const previous = editor.config
  expect(editor.outsideOval).toBe(true)
  expect(editor.status).toContain('out of sight at Kp 3')
  expect(editor.config).toEqual(previous)
  editor.place()
  expect(editor.outsideOval).toBe(false)
  expect({ ...editor.config, placement: previous.placement }).toEqual(previous)
  const sky = app.optics.value!
  expect(locateAurora(sky, sky.sky.utcMs, () => true).outsideOval).toBe(false)
  editor.patch({ placement: { kind: 'oval' }, brightness: 0 })
  expect(editor.outsideOval).toBe(false)
})
