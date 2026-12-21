import { assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { createScenario, resolveScenario } from '../scenarios'
import { createMeteor } from '../scenarios/meteors'
import { referenceMeteor, valid } from '../scenarios/meteors/fixture'
import { encodeScenarioFile, readScenarioFile } from '../scenarios/file'
import { changedSky, skyLink } from '../observer/scenarioLinks'
import { meteorReference } from '../observer/workspaceCapture'
import { observationWorkspace } from './workspace'
import { validateCheckpoint } from './contracts'
import { meteor, read } from './workspaceReader'

const plain = guideScenario()
const { values, epoch, entry } = referenceMeteor('PER')
const event = valid(createMeteor(values, epoch))
const versionTwo = { ...plain, formatVersion: 2, meteors: [event.definition] }
function local() {
  const parsed = resolveScenario(structuredClone(versionTwo))
  assert(parsed.ok)
  return parsed.scenario
}

it('round-trips the whole authored sky locally and never down-converts it to a public download', async () => {
  const { sky, presentation, opening, meteors } = local()
  const captured = createScenario({ sky, presentation, opening, meteors: meteors! })
  assert(captured.ok)
  expect(captured.scenario).toEqual(versionTwo)
  const download = encodeScenarioFile('My sky', captured.scenario)
  assert(download.ok)
  expect(await readScenarioFile(download.blob)).toEqual({
    ok: true,
    value: {
      type: 'emberwane-scenario',
      fileVersion: 2,
      title: 'My sky',
      scenario: captured.scenario,
    },
  })
  expect(
    await readScenarioFile(
      new Blob([
        JSON.stringify({
          type: 'emberwane-scenario',
          fileVersion: 1,
          title: 'Test',
          scenario: versionTwo,
        }),
      ]),
    ),
  ).toMatchObject({ ok: false })
  expect(encodeScenarioFile('Old file', plain).ok).toBe(true)
  expect(changedSky(skyLink(plain), captured.scenario)).toBe(true)
  const guide = skyLink(null, false, true)
  expect(changedSky(guide, plain)).toBe(false)
  expect(changedSky(guide, captured.scenario)).toBe(true)
})

it('requires nonempty, closed, bounded v2 records with exclusive claims and exact original revisions', () => {
  const bad = vi.fn()
  const list = [event.definition]
  Object.defineProperty(list, 0, { get: bad })
  const extra = structuredClone(event.definition)
  for (const meteors of [
    [],
    Array(1),
    Array(33).fill(event.definition),
    list,
    [event.definition, { ...extra, id: 'authored:another' }],
    [{ ...extra, previous: {} }],
    [{ ...extra, compatibility: { ...extra.compatibility, thermal: 999 } }],
  ]) {
    expect(resolveScenario({ ...versionTwo, meteors }).ok).toBe(false)
  }
  expect(bad).not.toHaveBeenCalled()
  expect(resolveScenario({ ...versionTwo, formatVersion: 1 }).ok).toBe(false)
  expect(resolveScenario({ ...versionTwo, formatVersion: 3 }).ok).toBe(false)
})

it('binds authored refs to the independent working definition, including when a source is outside the active stream', () => {
  const scenario = local()
  const crossing = meteorReference(event.incident)!
  expect(read(meteor(scenario), crossing).ok).toBe(true)
  expect(read(meteor(plain), crossing).ok).toBe(false)
  for (const change of [
    { id: 'authored:missing' },
    { utcMs: crossing.utcMs + 1 },
    { showerId: 'GEM' },
    { populationId: 'other' },
  ])
    expect(read(meteor(scenario), { ...crossing, ...change }).ok).toBe(false)
  const per = guideScenario('watchPerseids')
  const replaced = resolveScenario({
    ...versionTwo,
    sky: per.sky,
    compatibility: per.compatibility,
  })
  assert(replaced.ok)
  expect(read(meteor(replaced.scenario), meteorReference(entry)).ok).toBe(false)
  const snapshot = observationWorkspace(scenario, epoch, plain.opening.view, 1)
  const stored = {
    owner: null,
    workspaceId: 'one',
    version: 3,
    modifiedAt: 10,
    revision: 'new',
    snapshot,
  }
  expect(validateCheckpoint(stored, null)).toEqual({ ok: true, value: stored })
  expect(validateCheckpoint({ ...stored, version: 2 }, null).ok).toBe(false)
  expect(
    validateCheckpoint({ ...stored, snapshot: { ...snapshot, scenario: plain } }, null).ok,
  ).toBe(false)
})
