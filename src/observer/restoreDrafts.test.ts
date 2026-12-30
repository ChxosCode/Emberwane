import { withMeteorControls } from '../simulation/arrivals/controls'
import { createScenario } from '../scenarios'
import { assert, expect, it } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { observationWorkspace, type EditorDraft } from '../persistence/workspace'
import { sampleWorkspace } from '../persistence/workspaceFixture'
import { geminidShower, perseidShower, showerKey } from '../simulation/showers'
import { initialObservation } from './examples'
import { validateWorkspaceDrafts } from './restoreDrafts'
import { setupDraft, snapshotSetup } from './setupDraft'
import { createDraftRegistry, locationDrafts, setupDrafts } from './workspaceDrafts'

const scenario = guideScenario()
const base = observationWorkspace(scenario, scenario.sky.epochUtcMs, scenario.opening.view, 1)

function workspace(drafts: EditorDraft[]) {
  return { ...base, observation: { ...base.observation, drafts } }
}

function staged() {
  const start = initialObservation('watch')
  assert(start.observation)
  const draft = setupDraft({
    ...start,
    observation: start.observation,
    conditions: { ...start.conditions, limit: 0 },
  })
  draft.current.model = 'thermal'
  draft.current.structure = 'dust'
  draft.current = draft.choices.find((choice) => choice.shower === perseidShower)!
  draft.current.minimumMg = 0.05
  return [
    ...setupDrafts(draft),
    ...locationDrafts([
      { key: 'date', raw: '', committed: '2026-12-14' },
      { key: 'time', raw: '20:13', committed: '08:03:12' },
      { key: 'latitudeDeg', raw: '-91', committed: '43.00' },
      { key: 'longitudeDeg', raw: '-87.62', committed: '-87.62' },
      { key: 'elevationM', raw: '180', committed: '180' },
    ]),
    { editor: 'setup', field: 'raw.seed', text: '-5' },
    { editor: 'setup', field: 'raw.conditions.observerSeed', text: '' },
  ] satisfies EditorDraft[]
}

it('retains the full staged form through rollback and another capture until opened once', () => {
  const registry = createDraftRegistry(() => false)
  const rows = staged()
  const setup = validateWorkspaceDrafts(workspace(rows))
  registry.restore('observation', rows, setup)
  const undo = registry.backup()
  registry.clear('observation')
  expect(registry.takeSetup()).toBeUndefined()
  undo()
  expect(registry.capture('observation')).toEqual(rows)
  const draft = registry.takeSetup()
  assert(draft)
  expect(draft.options.conditions.limit).toBe(0)
  expect(draft.current.shower).toBe(perseidShower)
  expect(draft.current.minimumMg).toBe(0.05)
  expect(draft.choices.find((c) => c.shower === geminidShower)).toMatchObject({
    model: 'thermal',
    structure: 'dust',
  })
  expect(draft.location).toMatchObject({ latitudeDeg: 43, date: '2026-12-14', time: '08:03:12' })
  expect(registry.takeSetup()).toBeUndefined()
  expect(registry.take('observation', 'setup', 'latitudeDeg')).toBe('-91')
  expect(registry.take('observation', 'setup', 'committed.latitudeDeg')).toBe('43.00')
  expect(registry.take('observation', 'setup', 'raw.conditions.observerSeed')).toBe('')
  expect(registry.take('observation', 'setup', 'raw.conditions.observerSeed')).toBeUndefined()
  expect(registry.has('observation', 'setup')).toBe(true)
  draft.current.minimumMg = 100
  expect(
    rows.find((r) => r.field === 'shower.' + showerKey(perseidShower) + '.minimumMg')?.text,
  ).toBe('0.05')
})

it('keeps a comet request, camera choice and opening preference private through draft recovery', () => {
  const restored = validateWorkspaceDrafts(workspace(staged()))!
  // Legacy drafts have no comet fields and remain readable.
  expect(restored.requestedComet).toBeUndefined()
  expect(restored.centerComet).toBeUndefined()
  expect(restored.skipOpening).toBe(false)
  const original = setupDrafts(restored, false)
  restored.requestedComet = 'mcnaught'
  expect(setupDrafts(restored, false)).toEqual(original)
  restored.centerComet = 'mcnaught'
  expect(setupDrafts(restored, false)).not.toEqual(original)
  restored.skipOpening = true
  const rows = [...setupDrafts(restored), ...staged().slice(original.length)]
  const registry = createDraftRegistry(() => false)
  registry.restore('observation', rows, validateWorkspaceDrafts(workspace(rows)))
  const draft = registry.takeSetup()!
  expect(draft).toMatchObject({
    requestedComet: 'mcnaught',
    centerComet: 'mcnaught',
    skipOpening: true,
  })
  expect(registry.capture('observation')).toEqual(staged().slice(original.length))
  expect(registry.take('observation', 'setup', 'latitudeDeg')).toBe('-91')
  const observation = initialObservation('watch').observation!
  const committed = snapshotSetup(draft, observation)
  expect(committed).not.toHaveProperty('centerComet')
  expect(committed).not.toHaveProperty('requestedComet')
  expect(committed).not.toHaveProperty('skipOpening')
  draft.centerComet = undefined
  const unchecked = validateWorkspaceDrafts(
    workspace([...setupDrafts(draft), ...staged().slice(original.length)]),
  )!
  expect(unchecked.requestedComet).toBe('mcnaught')
  expect(unchecked.centerComet).toBeUndefined()
})

it.each([
  ['comet.requested', 'comet:neowise'],
  ['comet.center', '__proto__'],
  ['comet.center', ''],
  ['opening.skip', '1'],
])('rejects an invalid private setup row %s = %s', (field, text) => {
  const rows: EditorDraft[] = [...staged(), { editor: 'setup', field, text }]
  expect(() => validateWorkspaceDrafts(workspace(rows))).toThrow(RangeError)
})

it('rejects unknown options, altered inactive shower keys and invalid committed settings', () => {
  for (const [field, text] of [
    ['shower', 'PER.1.999'],
    ['shower.' + showerKey(geminidShower) + '.model', 'unknown'],
    ['shower.' + showerKey(geminidShower) + '.minimumMg', '0.012345'],
    ['seed', ''],
    ['entries', '0'],
    ['landscapeId', '__proto__'],
    ['conditions.limit', '9'],
    ['committed.latitudeDeg', '-91'],
    ['committed.date', '2026-02-30'],
    ['committed.time', '24:00'],
  ] as const) {
    const rows = staged().map((r) => (r.field === field ? { ...r, text } : r))
    expect(() => validateWorkspaceDrafts(workspace(rows)), field).toThrow(RangeError)
  }
  const rows = staged()
  expect(() => validateWorkspaceDrafts(workspace(rows.slice(1)))).toThrow(RangeError)
  expect(() =>
    validateWorkspaceDrafts(
      workspace([...rows, { editor: 'setup', field: 'options.seed', text: '1' }]),
    ),
  ).toThrow(RangeError)
})

it('checks semantic identifiers on active and parked work without requiring valid draft values', () => {
  const flight = sampleWorkspace(scenario, 'flight')
  assert(flight.kind === 'flight')
  const drafts: EditorDraft[] = [
    { editor: 'experiment', field: 'efficiencyPercent', text: '6' },
    { editor: 'camera', field: 'altitude', text: '' },
    { editor: 'conditions', field: 'observerSeed', text: '-1' },
    { editor: 'breakup', field: 'count', text: '500' },
    { editor: 'composition', field: 'preferences.sodium', text: '15' },
  ]
  expect(
    validateWorkspaceDrafts({ ...flight, investigation: { ...flight.investigation, drafts } }),
  ).toBeUndefined()
  const unknown = {
    ...flight.investigation,
    drafts: drafts.map((row) => ({ ...row, field: '__proto__' })),
  }
  expect(() => validateWorkspaceDrafts({ ...flight, previous: unknown })).toThrow(RangeError)
  expect(() => validateWorkspaceDrafts({ ...flight, investigation: unknown })).toThrow(RangeError)
})

it('keeps inactive editor values scoped, replaced and individually clearable', () => {
  let inspecting = true
  const registry = createDraftRegistry(() => inspecting)
  const camera = { editor: 'camera', field: 'azimuth', text: '-3' } as const
  registry.restore('observation', [camera])
  registry.restore('investigation', [
    { ...camera, text: '361' },
    { editor: 'train', field: 'wind.95.eastMS', text: '122' },
    { editor: 'recovery', field: 'hip', text: '1234567' },
  ])
  expect(registry.take('current', 'camera', 'azimuth')).toBe('361')
  registry.clear('investigation', 'train')
  expect(registry.capture('investigation')).toEqual([
    { editor: 'recovery', field: 'hip', text: '1234567' },
  ])
  registry.restore('investigation', [])
  expect(registry.capture('investigation')).toEqual([])
  inspecting = false
  expect(registry.take('current', 'camera', 'azimuth')).toBe('-3')
})

it('rolls back each draft once on either side of the editor remount', () => {
  const registry = createDraftRegistry(() => false)
  const seed = { editor: 'activity', field: 'seed', text: '-1' } as const
  const unmount = registry.register('observation', () => [seed])
  const undo = registry.backup()
  registry.clear('observation')
  undo()
  expect(registry.capture('observation')).toEqual([seed])
  unmount()
  const discard = registry.register('observation', () => [{ ...seed, text: '-2' }])
  undo()
  discard()
  expect(registry.capture('observation')).toEqual([seed])
})

it('restores staged controls by catalog identity and keeps legacy seed drafts separate from the adjusted population', () => {
  const meteorControls = { activity: 175, brightness: 5, fireballs: 2, originalSeed: 0 } as const
  const adjusted = createScenario({
    sky: { ...scenario.sky, meteorControls },
    opening: scenario.opening,
    presentation: scenario.presentation,
  })
  assert(adjusted.ok)
  const initial = initialObservation('watch')
  assert(initial.observation)
  const form = setupDraft({
    ...initial,
    observation: initial.observation,
    shower: withMeteorControls(initial.shower, meteorControls),
  })
  const edits = setupDrafts(form)
  const rows = [...edits, ...staged().slice(edits.length)]
  const registry = createDraftRegistry(() => false)
  registry.restore(
    'observation',
    rows,
    validateWorkspaceDrafts({ ...workspace(rows), scenario: adjusted.scenario }),
  )
  const reopened = registry.takeSetup()!
  expect(reopened.current.shower.meteorControls).toEqual(meteorControls)
  expect(setupDrafts(reopened)).toEqual(edits)
  expect(registry.has('observation', 'setup', 'raw.conditions.observerSeed')).toBe(true)
  expect(registry.take('observation', 'setup', 'raw.conditions.observerSeed')).toBe('')
  expect(registry.has('observation', 'setup', 'raw.conditions.observerSeed')).toBe(false)
  expect(registry.has('observation', 'setup', 'raw.seed')).toBe(true)
})
