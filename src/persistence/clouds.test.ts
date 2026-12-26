import { assert, expect, it } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { createScenario } from '../scenarios'
import { defaultAurora } from '../simulation/aurora/config'
import { defaultClouds } from '../simulation/clouds/config'
import {
  checkpointVersionFor,
  summarizeCheckpoint,
  summarizeContents,
  validateCheckpoint,
  validateScenarioRecord,
} from './contracts'
import { observationWorkspace } from './workspace'
import { sampleWorkspace } from './workspaceFixture'

const { sky, presentation, opening } = guideScenario()
function versionFive(enabled: boolean) {
  const result = createScenario({
    sky: { ...sky, atmosphere: 2 },
    presentation,
    opening,
    aurora: defaultAurora(),
    clouds: { ...defaultClouds('heavy'), enabled },
  })
  assert(result.ok)
  return result.scenario
}
const record = {
  id: 'sky',
  name: 'New skies',
  revision: 'saved',
  createdAt: 0,
  modifiedAt: 1,
  scenario: versionFive(false),
}
const checkpoint = {
  owner: 'sky',
  version: 6,
  revision: 'edit',
  modifiedAt: 2,
  workspaceId: 'mine',
}

it.each([false, true])(
  'keeps the checkpoint weather independent of the saved version (enabled %s)',
  (enabled) => {
    const scenario = versionFive(enabled)
    const snapshot = observationWorkspace(scenario, sky.epochUtcMs + 1000, opening.view, 1)
    const stored = { ...checkpoint, snapshot }
    expect(checkpointVersionFor(scenario)).toBe(6)
    expect(validateScenarioRecord({ ...record, scenario }, record.id)).toMatchObject({
      ok: true,
      value: { scenario },
    })
    expect(summarizeContents(scenario)).toEqual({
      cloudsEnabled: enabled,
      auroraMode: 'off',
      atmosphere: 2,
    })
    const result = summarizeCheckpoint(stored, record)
    assert(result.ok)
    expect(result.value).toMatchObject({ cloudsEnabled: enabled, diverged: enabled })
    expect(result.value).not.toHaveProperty('clouds')
    expect(validateCheckpoint(structuredClone(stored), record.id)).toStrictEqual({
      ok: true,
      value: stored,
    })
    for (const version of [2, 3, 4, 5, 7])
      expect(validateCheckpoint({ ...stored, version }, record.id)).toMatchObject({
        ok: false,
        reason: 'incompatible',
      })
    const future = { ...scenario, clouds: { ...scenario.clouds, revision: 2 } }
    expect(
      validateCheckpoint({ ...stored, snapshot: { ...snapshot, scenario: future } }, record.id),
    ).toMatchObject({ ok: false, reason: 'incompatible' })
    expect(validateScenarioRecord({ ...record, scenario: future }, record.id)).toMatchObject({
      ok: false,
      reason: 'incompatible',
    })
  },
)

it.each(['flight', 'train', 'recovery'] as const)(
  'restores %s independently of the latest weather',
  (kind) => {
    const snapshot = sampleWorkspace(versionFive(true), kind)
    const stored = { ...checkpoint, snapshot }
    expect(validateCheckpoint(structuredClone(stored), record.id)).toStrictEqual({
      ok: true,
      value: stored,
    })
    expect(summarizeCheckpoint(stored, record)).toMatchObject({
      value: { kind, cloudsEnabled: true, diverged: true },
    })
  },
)
