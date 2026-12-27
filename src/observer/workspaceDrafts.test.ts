import { expect, it, vi } from 'vitest'
import type { EditorDraft } from '../persistence/workspace'
import { geminidShower, perseidShower, showerKey } from '../simulation/showers'
import { defaultConditions } from '../simulation/visibility/environment'
import { setupDraft } from './setupDraft'
import { createDraftRegistry, locationDrafts, setupDrafts } from './workspaceDrafts'

it('owns one raw trial value per field, including empty text, until correction or a new investigation', () => {
  const registry = createDraftRegistry(() => true)
  const mass = { editor: 'experiment', field: 'massMg', text: '0.001' } as const
  const count = { editor: 'breakup', field: 'count', text: '' } as const
  registry.restore('investigation', [mass, count])
  const undo = registry.backup()
  expect(registry.trialText('breakup', 'count')).toBe('')
  expect(registry.writeTrial('experiment', 'massMg', '0.001')).toBe(false)
  expect(registry.writeTrial('experiment', 'massMg', '-1')).toBe(true)
  const saved = registry.capture('investigation')
  expect(saved).toEqual([count, { ...mass, text: '-1' }])
  expect(registry.capture('observation')).toEqual([])
  registry.clear('investigation', 'breakup')
  expect(registry.capture('investigation')).toEqual([{ ...mass, text: '-1' }])
  registry.writeTrial('experiment', 'massMg', null)
  expect(registry.capture('investigation')).toEqual([])
  undo()
  expect(registry.capture('investigation')).toEqual([mass, count])
  registry.restore('investigation', [])
  expect(registry.trialText('experiment', 'massMg')).toBeNull()
  expect(saved).toEqual([count, { ...mass, text: '-1' }])
})

it('reads only the requested workspace on demand, detaches its strings and retires closed editors', () => {
  let inspecting = false
  const registry = createDraftRegistry(() => inspecting)
  const seed: EditorDraft = { editor: 'conditions', field: 'observerSeed', text: '-1' }
  const map = vi.fn(() => [seed])
  const trial: EditorDraft = { editor: 'experiment', field: 'efficiencyPercent', text: '6' }
  const live = [trial]
  const study = vi.fn(() => live)
  const camera = { editor: 'camera', field: 'altitude', text: '' } as const
  registry.register('observation', map)
  const close = registry.register('investigation', study)
  registry.register('current', () => [camera])
  expect(map).not.toHaveBeenCalled()
  expect(registry.capture('observation')).toEqual([seed, camera])
  expect(study).not.toHaveBeenCalled()
  inspecting = true
  const snapshot = registry.capture('investigation')
  expect(snapshot).toEqual([trial, camera])
  expect(Object.isFrozen(snapshot)).toBe(true)
  expect(Object.isFrozen(snapshot[0])).toBe(true)
  expect(snapshot[0]).not.toBe(trial)
  expect(map).toHaveBeenCalledOnce()
  live[0] = { ...trial, text: '3' }
  expect(snapshot[0]?.text).toBe('6')
  expect(registry.capture('investigation')[0]?.text).toBe('3')
  close()
  expect(registry.capture('investigation')).toEqual([camera])
  expect(registry.capture('observation')).toHaveLength(1)
})

it('captures every staged setup choice separately, including inactive showers and manual zero', () => {
  const draft = setupDraft({
    shower: geminidShower,
    observation: {
      epochUtcMs: Date.UTC(2026, 11, 14, 8),
      site: { latitudeDeg: 20, longitudeDeg: 25, elevationM: 50 },
    },
    landscapeId: 'mountain-valley',
    conditions: { ...defaultConditions },
    seed: 37,
    model: 'thermal',
    profile: 'mixture',
    structure: 'dust',
    minimumMg: 10,
    entries: false,
    flights: true,
    enhanced: true,
    spectral: true,
    optics: 'reference',
    paths: true,
  })
  const gem = 'shower.' + showerKey(geminidShower)
  const per = 'shower.' + showerKey(perseidShower)
  draft.current = draft.choices.find((choice) => choice.shower === perseidShower)!
  draft.current.model = 'classical'
  draft.current.profile = 'reference'
  draft.current.structure = 'intact'
  draft.current.minimumMg = 100
  draft.options.conditions.observerSeed = 31
  const fields = setupDrafts(draft)
  expect(fields.every(({ editor }) => editor === 'setup')).toBe(true)
  expect(new Set(fields.map((item) => item.field)).size).toBe(fields.length)
  expect(Object.fromEntries(fields.map((item) => [item.field, item.text]))).toEqual({
    shower: showerKey(perseidShower),
    [gem + '.model']: 'thermal',
    [gem + '.profile']: 'mixture',
    [gem + '.structure']: 'dust',
    [gem + '.minimumMg']: '10',
    [per + '.model']: 'classical',
    [per + '.profile']: 'reference',
    [per + '.structure']: 'intact',
    [per + '.minimumMg']: '100',
    seed: '37',
    landscapeId: 'mountain-valley',
    entries: 'false',
    flights: 'true',
    enhanced: 'true',
    spectral: 'true',
    optics: 'reference',
    paths: 'true',
    'conditions.skyMag': '21.7',
    'conditions.extinction': '0.2',
    'conditions.moonlight': 'true',
    'conditions.sunlight': 'true',
    'conditions.sensitivity': '0',
    'conditions.limit': 'null',
    'conditions.azimuthDeg': '0',
    'conditions.observerSeed': '31',
  })
  draft.options.conditions.limit = 0
  expect(setupDrafts(draft)).toContainEqual({
    editor: 'setup',
    field: 'conditions.limit',
    text: '0',
  })
  expect(fields).toContainEqual({ editor: 'setup', field: 'conditions.limit', text: 'null' })
})

it('keeps unsubmitted location text and distinct committed strings without parsing or correction', () => {
  const rows = [
    { key: 'date', raw: '', committed: '2026-12-14' },
    { key: 'time', raw: '08:07:40', committed: '08:00:00' },
    { key: 'latitudeDeg', raw: '91', committed: '41.875' },
    { key: 'longitudeDeg', raw: '-87.62300', committed: '-87.62300' },
    { key: 'elevationM', raw: '0', committed: '0' },
  ] as const
  const values = locationDrafts(rows)
  expect(values.every(({ editor }) => editor === 'setup')).toBe(true)
  expect(Object.fromEntries(values.map((item) => [item.field, item.text]))).toEqual({
    date: '',
    'committed.date': '2026-12-14',
    time: '08:07:40',
    'committed.time': '08:00:00',
    latitudeDeg: '91',
    'committed.latitudeDeg': '41.875',
    longitudeDeg: '-87.62300',
    elevationM: '0',
  })
})
