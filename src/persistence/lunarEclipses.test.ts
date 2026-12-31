import { assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { sharedScenario, sharingDraft } from '../observer/sharedScenario'
import { winterSky } from '../observer/winterSky'
import { createScenario, resolveScenario, type ScenarioValues } from '../scenarios'
import { encodeScenarioFile, readScenarioFile, reviewSavedSky } from '../scenarios/file'
import { defaultClouds } from '../simulation/clouds/config'
import {
  checkpointVersionFor,
  summarizeCheckpoint,
  summarizeContents,
  validateCheckpoint,
} from './contracts'
import { observationWorkspace } from './workspace'
import { sampleWorkspace } from './workspaceFixture'

const { sky, presentation, opening } = guideScenario()
const { meteors, aurora } = winterSky()
const exploration = { name: 'Chicago', zone: 'America/Chicago', activity: 'seasonal' } as const
const meteorControls = { activity: 125, brightness: 5, fireballs: 1, originalSeed: 911 } as const
const weather = { ...defaultClouds('sparse'), enabled: true }
const air = { ...sky, atmosphere: 2 as const }
const candidates: ScenarioValues[] = [
  { sky, presentation, opening },
  { sky, presentation, opening, meteors: meteors! },
  { sky, presentation, opening, aurora: aurora! },
  { sky: air, presentation, opening },
  { sky: air, presentation, opening, clouds: weather },
  { sky: { ...air, exploration }, presentation, opening, clouds: { ...weather, enabled: false } },
  {
    sky: { ...air, exploration, meteorControls },
    presentation,
    opening,
    aurora: aurora!,
    clouds: weather,
    meteors: meteors!,
  },
]
function saved(values: ScenarioValues) {
  const result = createScenario(values)
  assert(result.ok)
  return result.scenario
}

it.each(candidates.map((values, i) => ({ values, version: i + 1 })))(
  'preserves every field of v$version when adding only eclipse lighting',
  async ({ values, version }) => {
    const original = saved(values)
    expect(original.formatVersion).toBe(version)
    const upgraded = saved({ ...values, sky: { ...values.sky, lunarEclipses: 1 } })
    expect(upgraded).toEqual({
      ...original,
      formatVersion: 8,
      sky: { ...original.sky, lunarEclipses: 1 },
    })
    expect(resolveScenario({ ...original, sky: upgraded.sky }).ok).toBe(false)
    expect(resolveScenario({ ...upgraded, sky: original.sky }).ok).toBe(false)

    for (const current of [original, upgraded]) {
      const encoded = encodeScenarioFile('Observing', current)
      assert(encoded.ok)
      const opened = await readScenarioFile(encoded.blob)
      assert(opened.ok)
      expect(opened.value).toStrictEqual(reviewSavedSky('Observing', current))
      const expected = current === original ? version + 1 : 9
      expect(checkpointVersionFor(current)).toBe(expected)
      const snapshot = observationWorkspace(current, sky.epochUtcMs, opening.view, 1)
      const work = {
        owner: 'parent',
        version: expected,
        workspaceId: 'one',
        revision: 'edit',
        modifiedAt: 1,
        snapshot,
      }
      expect(validateCheckpoint(structuredClone(work), 'parent')).toEqual({ ok: true, value: work })
      expect(
        validateCheckpoint({ ...work, version: expected === 9 ? version + 1 : 9 }, 'parent'),
      ).toMatchObject({ ok: false, reason: 'incompatible' })
      const record = {
        id: 'parent',
        revision: 'saved',
        createdAt: 0,
        modifiedAt: 1,
        name: 'Observing',
        scenario: original,
      }
      expect(summarizeCheckpoint(work, record)).toMatchObject({
        value: { diverged: current !== original },
      })
    }
  },
)

it('requires a plain supported revision, the correct envelope and an independent weather model', async () => {
  const scenario = saved({ sky: { ...sky, lunarEclipses: 1 }, presentation, opening })
  expect(summarizeContents(scenario)).toStrictEqual({ lunarEclipses: 1 })
  const file = reviewSavedSky('Eclipse', scenario)
  const read = (value: unknown) => readScenarioFile(new Blob([JSON.stringify(value)]))
  const getter = vi.fn(() => 1)
  const invalid = (body: unknown) => ({ ...scenario, sky: body })
  expect(
    resolveScenario(invalid(Object.defineProperty({ ...sky }, 'lunarEclipses', { get: getter })))
      .ok,
  ).toBe(false)
  expect(getter).not.toHaveBeenCalled()
  for (const value of [0, undefined, null, true, '1', 2])
    expect(resolveScenario(invalid({ ...sky, lunarEclipses: value })).ok).toBe(false)
  expect(await read({ ...file, scenario: invalid({ ...sky, lunarEclipses: 2 }) })).toMatchObject({
    ok: false,
    message: expect.stringMatching(/lunar eclipse model revision/),
  })
  expect((await read({ ...file, fileVersion: 7 })).ok).toBe(false)
  expect(resolveScenario({ ...scenario, clouds: weather }).ok).toBe(false)
  expect(resolveScenario(invalid({ ...scenario.sky, eclipseLight: 0.001 })).ok).toBe(false)
})

it('removing an inactive aurora for sharing keeps the requested eclipse model', () => {
  const original = saved({
    sky: { ...sky, lunarEclipses: 1 },
    presentation,
    opening,
    aurora: { ...aurora!, enabled: false },
  })
  const shared = sharedScenario(original, {
    ...sharingDraft(original),
    omit: true,
    alternate: true,
    longitudeDeg: '0',
  })
  expect(shared.scenario).toMatchObject({
    formatVersion: 8,
    sky: { lunarEclipses: 1, site: { longitudeDeg: 0 } },
  })
  expect(shared.scenario).not.toHaveProperty('aurora')
  expect(shared.scenario).not.toHaveProperty('sky.atmosphere')
})

it.each(['flight', 'train', 'recovery'] as const)(
  'retains an eclipse-aware %s study and its private drafts in v9',
  (kind) => {
    const scenario = saved({
      sky: { ...air, lunarEclipses: 1 },
      presentation,
      opening,
      clouds: weather,
    })
    const work = sampleWorkspace(scenario, kind)
    const snapshot = {
      ...work,
      observation: {
        ...work.observation,
        drafts: [{ editor: 'conditions', field: 'seed', text: '-1' }],
      },
    }
    const record = {
      owner: 'sky',
      version: 9,
      workspaceId: 'one',
      revision: 'edit',
      modifiedAt: 2,
      snapshot,
    }
    expect(validateCheckpoint(structuredClone(record), 'sky')).toStrictEqual({
      ok: true,
      value: record,
    })
  },
)
