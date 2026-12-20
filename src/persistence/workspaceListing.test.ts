import { afterEach, assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import * as arrivals from '../simulation/arrivals'
import { summarizeCheckpoint, validateCheckpoint, validateScenarioRecord } from './contracts'
import { flightCompatibility } from './flight'
import { sampleWorkspace } from './workspaceFixture'

const sky = guideScenario()
const working = sampleWorkspace(sky, 'recovery')
const record = {
  id: 'one',
  name: 'Winter',
  revision: 'open-v1',
  createdAt: 4,
  modifiedAt: 7,
  scenario: sky,
}
const stored = {
  owner: record.id,
  workspaceId: 'private',
  version: 2,
  revision: 'edit-v1',
  modifiedAt: 9,
  snapshot: working,
}

afterEach(() => vi.restoreAllMocks())

it('exposes only the private destination and review keys, without generating arrivals', () => {
  assert(working.kind === 'recovery')
  const valley = { ...working.investigation.flight, landscapeId: 'mountain-valley' as const }
  const flight = { ...valley, compatibility: flightCompatibility(sky, valley, true) }
  const drafts = [{ editor: 'recovery', field: 'hip', text: '0123456789' }]
  const input = {
    ...stored,
    snapshot: { ...working, investigation: { ...working.investigation, flight, drafts } },
  }
  const lookup = vi.spyOn(arrivals, 'createEntryLookup')
  const summary = summarizeCheckpoint(input, record)
  assert(summary.ok)
  expect(summary.value).toEqual({
    owner: record.id,
    workspaceId: stored.workspaceId,
    revision: stored.revision,
    modifiedAt: stored.modifiedAt,
    name: record.name,
    scenarioRevision: record.revision,
    showerId: 'GEM',
    kind: 'recovery',
    landscapeId: 'mountain-valley',
    utcMs: working.observation.utcMs,
    diverged: false,
  })
  expect(Object.isFrozen(summary.value)).toBe(true)
  expect(lookup).not.toHaveBeenCalled()
})

it('checks the full crossing only on use, with no preview granting authority', () => {
  assert(working.kind === 'recovery')
  const original = working.investigation.flight
  const entry = { ...original.entry, utcMs: original.entry.utcMs - 1 }
  const input = {
    ...stored,
    snapshot: {
      ...working,
      investigation: { ...working.investigation, flight: { ...original, entry } },
    },
  }
  expect(summarizeCheckpoint(input, record).ok).toBe(true)
  expect(validateCheckpoint(input, record.id)).toMatchObject({ ok: false, reason: 'invalid' })
  const unknown = { ...entry, populationId: 'absent' }
  expect(
    summarizeCheckpoint(
      {
        ...stored,
        snapshot: {
          ...working,
          investigation: { ...working.investigation, flight: { ...original, entry: unknown } },
        },
      },
      record,
    ),
  ).toMatchObject({ ok: false, reason: 'invalid' })
})

it('distinguishes definition changes from reordered keys or navigation alone', () => {
  const { sky: config, presentation, opening, compatibility, formatVersion } = sky
  const reordered = validateScenarioRecord(
    { ...record, scenario: { compatibility, opening, presentation, sky: config, formatVersion } },
    record.id,
  )
  assert(reordered.ok)
  expect(summarizeCheckpoint(stored, reordered.value)).toMatchObject({
    ok: true,
    value: { diverged: false },
  })
  for (const edits of [
    { sky: { ...config, seed: config.seed + 1 } },
    { opening: { ...opening, autoplay: !opening.autoplay } },
    { presentation: { ...presentation, planets: !presentation.planets } },
  ]) {
    const parent = validateScenarioRecord({ ...record, scenario: { ...sky, ...edits } }, record.id)
    assert(parent.ok)
    expect(summarizeCheckpoint(stored, parent.value)).toMatchObject({
      ok: true,
      value: { diverged: true },
    })
  }
})

it('does not present broken, mismatched or unsupported records as recoverable', () => {
  assert(working.kind === 'recovery')
  const stale = { ...working.investigation.recovery, version: 999 }
  const newer = { ...working, investigation: { ...working.investigation, recovery: stale } }
  for (const change of [{ version: 3 }, { snapshot: newer }])
    expect(summarizeCheckpoint({ ...stored, ...change }, record)).toMatchObject({
      ok: false,
      reason: 'incompatible',
    })
  for (const change of [
    { owner: 'wrong' },
    { modifiedAt: Number.MAX_SAFE_INTEGER },
    { snapshot: {} },
  ])
    expect(summarizeCheckpoint({ ...stored, ...change }, record)).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
})
