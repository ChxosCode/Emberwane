import { assert, expect, it } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { resolveScenario } from '../scenarios'
import {
  checkRevision,
  scenarioName,
  suggestCopyName,
  validateCheckpoint,
  validateScenarioRecord,
} from './contracts'

const gem = guideScenario()
const record = {
  id: 'valley',
  name: 'Winter over the Valley',
  createdAt: 100,
  modifiedAt: 200,
  revision: 'saved',
  scenario: gem,
}
const checkpoint = {
  owner: record.id,
  version: 1,
  revision: 'private',
  modifiedAt: 300,
  snapshot: {
    scenario: guideScenario('watchPerseids'),
    utcMs: Date.UTC(2026, 7, 13, 8, 20) + 0.125,
    view: { azimuth: 359.875, altitude: 23, fov: 32 },
    rate: 0.25,
  },
}

it('trims display names and suggests an unused copy name without reserving it', () => {
  const name = 'Vallée ★'
  expect(scenarioName('  ' + name + '\t')).toEqual({ ok: true, value: name })
  for (const value of ['', ' \n ', null, 1]) {
    expect(scenarioName(value)).toMatchObject({ ok: false, reason: 'invalid' })
  }
  const existing = [name, name, name + ' copy', name + ' copy 2']
  expect(suggestCopyName(name, [])).toBe(name + ' copy')
  expect(suggestCopyName(' ' + name, existing)).toBe(name + ' copy 3')
  expect(suggestCopyName(name, [...existing, name + ' copy 4'])).toBe(name + ' copy 3')
})

it('allows only a matching revision or an insert into an empty slot', () => {
  expect(checkRevision(null, null).ok).toBe(true)
  expect(checkRevision('current', 'current').ok).toBe(true)
  for (const expected of [null, 'stale']) {
    expect(checkRevision('current', expected)).toMatchObject({ ok: false, reason: 'conflict' })
  }
  expect(checkRevision(null, 'deleted')).toMatchObject({ ok: false, reason: 'missing' })
})

it.each(['watch', 'watchPerseids'] as const)(
  'recovers the complete %s definition from a structured clone',
  (id) => {
    const original = { ...record, scenario: guideScenario(id) }
    const input = structuredClone(original)
    const result = validateScenarioRecord(input, record.id)
    assert(result.ok)
    expect(result.value).toStrictEqual(original)
    expect(result.value.scenario.sky.conditions).not.toBe(input.scenario.sky.conditions)
    expect(Object.isFrozen(result.value)).toBe(true)
    expect(Object.isFrozen(result.value.scenario.sky.conditions)).toBe(true)
    expect(Object.isFrozen(input.scenario.sky.conditions)).toBe(false)
    expect(resolveScenario(result.value.scenario).ok).toBe(true)
    expect(resolveScenario(result.value).ok).toBe(false)
  },
)

it('retains the working sky independently of the latest saved sky and the opening rule', () => {
  const { scenario } = checkpoint.snapshot
  const opening = { ...scenario.opening, time: { kind: 'relative', offsetMs: -1050.625 } }
  const snapshot = { ...checkpoint.snapshot, scenario: { ...scenario, opening } }
  const saved = validateScenarioRecord(record, record.id)
  assert(saved.ok)
  expect(saved.value.scenario.sky.shower.id).toBe('GEM')
  for (const owner of [record.id, null]) {
    const original = { ...checkpoint, owner, snapshot }
    const input = structuredClone(original)
    const result = validateCheckpoint(input, owner)
    assert(result.ok)
    input.snapshot.view.fov = 90
    expect(result.value).toMatchObject({
      owner,
      version: 1,
      revision: original.revision,
      modifiedAt: original.modifiedAt,
    })
    expect(result.value.snapshot).toMatchObject({
      kind: 'observation',
      scenario: snapshot.scenario,
      observation: { utcMs: snapshot.utcMs, rate: snapshot.rate, view: snapshot.view },
      investigation: null,
      previous: null,
    })
    expect(Object.isFrozen(result.value)).toBe(true)
    expect(Object.isFrozen(result.value.snapshot)).toBe(true)
    expect(Object.isFrozen(result.value.snapshot.observation.view)).toBe(true)
    const restored = resolveScenario(result.value.snapshot.scenario)
    assert(restored.ok)
    expect(restored.scenario.sky.shower.id).toBe('PER')
    expect(restored.resolved.openingUtcMs).toBe(scenario.sky.epochUtcMs - 1050.625)
  }
})

const invalid = { ok: false, reason: 'invalid' }
const incompatible = { ok: false, reason: 'incompatible' }

it('reports unsupported versions and changed scientific revisions as incompatible', () => {
  for (const scenario of [
    { ...gem, formatVersion: 999 },
    { ...gem, compatibility: { ...gem.compatibility, sharedScience: 999 } },
  ]) {
    expect(validateScenarioRecord({ ...record, scenario }, record.id)).toMatchObject(incompatible)
    const snapshot = { ...checkpoint.snapshot, scenario }
    expect(validateCheckpoint({ ...checkpoint, snapshot }, record.id)).toMatchObject(incompatible)
  }
  expect(validateCheckpoint({ ...checkpoint, version: 999 }, record.id)).toMatchObject(incompatible)
})

it('checks local field descriptors before reading or cloning a draft', () => {
  const input = {
    ...record,
    get name() {
      throw Error('Unexpected accessor call')
    },
  }
  expect(validateScenarioRecord(input, record.id)).toMatchObject(invalid)
  const snapshot = Object.defineProperty({ ...checkpoint.snapshot }, 'trial', { value: 6 })
  expect(validateCheckpoint({ ...checkpoint, snapshot }, record.id)).toMatchObject(invalid)
})

it('rejects misfiled records, invalid metadata and private fields on portable skies', () => {
  expect(validateScenarioRecord(record, 'another')).toMatchObject(invalid)
  expect(validateCheckpoint(checkpoint, null)).toMatchObject(invalid)
  expect(validateCheckpoint({ ...checkpoint, owner: null }, record.id)).toMatchObject(invalid)
  for (const change of [
    { name: ' ' },
    { revision: '' },
    { modifiedAt: NaN },
    { modifiedAt: 99 },
    { checkpoint },
    { scenario: { ...gem, checkpoint } },
    { scenario: { ...gem, sky: { ...gem.sky, seed: Infinity } } },
  ]) {
    expect(validateScenarioRecord({ ...record, ...change }, record.id)).toMatchObject(invalid)
  }
})

it('validates private time, camera and speed separately from a valid opening', () => {
  for (const change of [
    { playing: true },
    { utcMs: 9e15 },
    { utcMs: NaN },
    { rate: 3 },
    { view: { ...checkpoint.snapshot.view, altitude: -1 } },
    { view: { ...checkpoint.snapshot.view, fov: 0 } },
  ]) {
    const snapshot = { ...checkpoint.snapshot, ...change }
    expect(validateCheckpoint({ ...checkpoint, snapshot }, record.id)).toMatchObject(invalid)
  }
})
