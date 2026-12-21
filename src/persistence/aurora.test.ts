import { assert, expect, it } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { createScenario } from '../scenarios'
import { createMeteor } from '../scenarios/meteors'
import { referenceMeteor, valid } from '../scenarios/meteors/fixture'
import { defaultAurora } from '../simulation/aurora/config'
import {
  checkpointVersionFor,
  summarizeCheckpoint,
  summarizeContents,
  validateCheckpoint,
  validateScenarioRecord,
} from './contracts'
import { sampleWorkspace } from './workspaceFixture'
import { observationWorkspace } from './workspace'

const guide = guideScenario()
const { sky, presentation, opening } = guide
const { values, epoch } = referenceMeteor()
const meteor = valid(createMeteor(values, epoch)).definition
const record = {
  id: 'sky',
  name: 'Night',
  createdAt: 0,
  modifiedAt: 1,
  revision: 'saved',
  scenario: guide,
}
const checkpoint = { version: 4, workspaceId: 'one', owner: 'sky', revision: 'work', modifiedAt: 5 }

it.each([false, true])(
  'keeps v4 autosaves independent of their saved sky, authored events present = %s',
  (authored) => {
    const result = createScenario({
      sky,
      presentation,
      opening,
      aurora: { ...defaultAurora(), enabled: true },
      ...(authored && { meteors: [meteor] }),
    })
    assert(result.ok)
    const { scenario } = result
    expect(checkpointVersionFor(scenario)).toBe(4)
    expect(validateScenarioRecord({ ...record, scenario }, record.id)).toMatchObject({
      ok: true,
      value: { scenario },
    })
    expect(summarizeContents(scenario)).toStrictEqual({
      auroraMode: 'oval',
      ...(authored && { authoredCount: 1 }),
    })
    const snapshot = observationWorkspace(scenario, sky.epochUtcMs, opening.view, 1)
    const stored = { ...checkpoint, snapshot }
    expect(validateCheckpoint(stored, record.id)).toStrictEqual({ ok: true, value: stored })
    for (const version of [2, 3]) {
      expect(validateCheckpoint({ ...stored, version }, record.id)).toMatchObject({
        ok: false,
        reason: 'incompatible',
      })
    }
    expect(
      validateCheckpoint({ ...stored, snapshot: { ...snapshot, scenario: guide } }, record.id),
    ).toMatchObject({ ok: false, reason: 'incompatible' })
    const summary = summarizeCheckpoint(stored, record)
    assert(summary.ok)
    expect(summary.value).toMatchObject({ diverged: true, auroraMode: 'oval' })
    expect(summary.value).not.toHaveProperty('aurora')
    expect(summarizeCheckpoint(stored, { ...record, scenario })).toMatchObject({
      value: { diverged: false },
    })
  },
)

it.each(['flight', 'train', 'recovery'] as const)(
  'round-trips an unfinished %s above an aurora with a private invalid seed',
  (kind) => {
    const result = createScenario({ sky, presentation, opening, aurora: defaultAurora() })
    assert(result.ok)
    const source = sampleWorkspace(result.scenario, kind)
    const drafts = [{ editor: 'aurora', field: 'seed', text: '-1' }]
    const snapshot = { ...source, observation: { ...source.observation, drafts } }
    const stored = { ...checkpoint, snapshot }
    const decoded = validateCheckpoint(structuredClone(stored), record.id)
    expect(decoded).toStrictEqual({ ok: true, value: stored })
    expect(decoded.ok && decoded.value.snapshot.scenario.aurora?.seed).toBe(defaultAurora().seed)
    const invalid = { ...source.investigation, drafts }
    expect(
      validateCheckpoint({ ...stored, snapshot: { ...source, investigation: invalid } }, record.id)
        .ok,
    ).toBe(false)
    const incompatible = { ...source.observation, drafts: [{ ...drafts[0], field: 'unexpected' }] }
    expect(
      validateCheckpoint(
        { ...stored, snapshot: { ...source, observation: incompatible } },
        record.id,
      ).ok,
    ).toBe(false)
  },
)
