import { assert, expect, it, vi } from 'vitest'
import { examples } from '../observer/examples'
import { recoveryRates } from '../observer/useRecovery'
import { trainDurationS, trainRates } from '../observer/useTrain'
import { recovery, train } from './studies'
import { sampleRecovery, sampleTrain } from './studiesFixture'
import { read, type MeteorRef } from './workspaceReader'

const guide = examples.watch
const entry: MeteorRef = {
  ...guide.target,
  populationId: 'stream',
  showerId: guide.shower.id,
  showerVersion: guide.shower.version,
}
const plume = sampleTrain(entry)
const study = sampleRecovery(entry)
const invalid = { ok: false, reason: 'invalid' }
const incompatible = { ok: false, reason: 'incompatible' }

it('retains private study cameras, signed offsets, windows and study-specific rates', () => {
  for (const rate of trainRates) {
    const state = { ...plume, rate, zoom: false, endOffsetMs: trainDurationS * 1000 }
    expect(read(train(entry), state)).toStrictEqual({ ok: true, value: state })
  }
  for (const rate of recoveryRates) {
    const state = { ...study, rate }
    expect(read(recovery(entry), state)).toStrictEqual({ ok: true, value: state })
  }
  expect(read(train(entry), { ...plume, endOffsetMs: -142.5 }).ok).toBe(true)
  expect(read(recovery(entry), { ...study, windowS: 600, endOffsetMs: 600_000 }).ok).toBe(true)
})

it('copies all three wind nodes and both observers including the original reset targets', () => {
  const saved = read(train(entry), structuredClone(plume))
  assert(saved.ok)
  expect(saved.value).toStrictEqual(plume)
  expect(Object.isFrozen(saved.value.settings.wind)).toBe(true)
  expect(Object.isFrozen(saved.value.settings.wind[0])).toBe(true)
  const input = structuredClone(study)
  const result = read(recovery(entry), input)
  assert(result.ok)
  expect(result.value).toStrictEqual(study)
  expect(result.value.b).not.toBe(input.b)
  expect(result.value.b.gaze).not.toEqual(result.value.previousObserver?.gaze)
  expect(Object.isFrozen(result.value.defaults.b.gaze)).toBe(true)
  expect(result.value.target.hip).toBeNull()
  expect(result.value.defaults.target.hip).toBe(104756)
})

it('rejects unrelated meteors and incompatible study dependencies', () => {
  expect(read(train(entry), { ...plume, entryId: 'other' })).toMatchObject(invalid)
  expect(read(recovery(entry), { ...study, entryId: 'other' })).toMatchObject(invalid)
  expect(read(train(entry), { ...plume, version: 999 })).toMatchObject(incompatible)
  for (const change of [{ version: 999 }, { illuminationVersion: 999 }, { showerKey: 'GEM.1.999' }])
    expect(read(recovery(entry), { ...study, ...change })).toMatchObject(incompatible)
})

it('checks train controls and rejects extra wind properties and compiled deposits', () => {
  const { settings } = plume
  for (const change of [
    { rate: 0.1 },
    { tab: 'data' },
    { target: 'fixed' },
    { zoom: true, endOffsetMs: 30_001 },
    { zoom: false, endOffsetMs: 900_001 },
    { view: { ...plume.view, fov: 0.5 } },
    { endOffsetMs: -1e9 },
    { settings: { ...settings, ozone: 3.01 } },
    { settings: { ...settings, centerKm: 106 } },
    { settings: { ...settings, wind: settings.wind.slice(0, 2) } },
    { settings: { ...settings, wind: settings.wind.map((v) => ({ ...v, eastMS: 101 })) } },
    { settings: { ...settings, wind: settings.wind.map((v) => ({ ...v, speed: 10 })) } },
    { settings: { ...settings, wind: [...settings.wind, settings.wind[0]] } },
    { deposits: new Float64Array(0) },
  ])
    expect(read(train(entry), { ...plume, ...change })).toMatchObject(invalid)
  const getter = vi.fn(() => settings.wind[1])
  const wind = Object.defineProperty([...settings.wind], 1, { get: getter })
  expect(read(train(entry), { ...plume, settings: { ...settings, wind } })).toMatchObject(invalid)
  expect(getter).not.toHaveBeenCalled()
})

it('bounds gaze, targets, observer defaults and the selected Recovery interval', () => {
  for (const change of [
    { rate: 600 },
    { slot: 'C' },
    { metric: 'unknown' },
    { windowS: 3 },
    { endOffsetMs: 2_001 },
    { endOffsetMs: -1e9 },
    { nextMag: NaN },
    { target: { hip: 1.25, magnitude: 6 } },
    { target: { hip: null, magnitude: 9 } },
    { a: { ...study.a, gaze: { azimuthDeg: 360, altitudeDeg: 80 } } },
    { b: { ...study.b, strength: -0.1 } },
    { previousObserver: { ...study.b, slowShare: 1.01 } },
    { defaults: { ...study.defaults, showGaze: 'yes' } },
    { history: [] },
  ])
    expect(read(recovery(entry), { ...study, ...change })).toMatchObject(invalid)
})
