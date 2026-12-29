import { assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { resolveScenario } from '../scenarios'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { geminidShower } from '../simulation/showers'
import { validateCheckpoint, validateSnapshot } from './contracts'
import { flightCompatibility } from './flight'
import { guideEntry, sampleFlight } from './flightFixture'
import { observationWorkspace, type EditorDraft } from './workspace'
import { sampleWorkspace } from './workspaceFixture'

const sky = guideScenario()
const start = sky.sky.epochUtcMs
const base = observationWorkspace(sky, start + 10000.625, sky.opening.view, 60)
const gem = guideEntry(sky)
const invalid = { ok: false, reason: 'invalid' }
const incompatible = { ok: false, reason: 'incompatible' }

it.each(['watch', 'watchPerseids'] as const)(
  'round trips every private destination on %s without altering the opening',
  (id) => {
    const scenario = guideScenario(id)
    for (const kind of ['observation', 'flight', 'train', 'recovery'] as const) {
      const snapshot =
        kind === 'observation'
          ? observationWorkspace(scenario, start, scenario.opening.view, 1)
          : sampleWorkspace(scenario, kind)
      const stored = {
        version: 2,
        owner: 'local',
        workspaceId: 'session-a',
        revision: 'r1',
        modifiedAt: 1,
        snapshot,
      }
      const result = validateCheckpoint(structuredClone(stored), 'local')
      assert(result.ok)
      expect(result.value).toStrictEqual(stored)
      expect(result.value.snapshot.scenario).not.toBe(scenario)
      expect(Object.isFrozen(result.value.snapshot.observation.view)).toBe(true)
      expect(resolveScenario(result.value.snapshot).ok).toBe(false)
      expect(resolveScenario(result.value.snapshot.scenario).ok).toBe(true)
    }
  },
)

it('retains both return points, an independent previous meteor and raw drafts during Recovery', () => {
  const candidate = sampleWorkspace(sky, 'recovery')
  assert(candidate.kind === 'recovery')
  const other = createArrivals(sky.sky.seed, geminidShower)
    .between(start, start + 60000, entryRegion(sky.sky.site, 150))
    .find((e) => e.id !== gem.id && e.massMg >= sky.sky.minimumMg)!
  const { id, utcMs, showerId, showerVersion, populationId } = other
  const prior = sampleFlight(sky, false, { id, utcMs, showerId, showerVersion, populationId })
  const drafts: EditorDraft[] = [
    { editor: 'experiment', field: 'efficiencyPercent', text: '6' },
    { editor: 'breakup', field: 'count', text: '' },
  ]
  const input = {
    ...candidate,
    previous: { flight: prior, train: null, recovery: null, drafts: [] },
    investigation: { ...candidate.investigation, drafts },
    observation: {
      ...candidate.observation,
      utcMs: start - 10500.25,
      earliestUtcMs: start - 11500,
      navigation: {
        allSky: true,
        skyExpanded: false,
        entriesExpanded: true,
        selected: gem,
        recent: prior.entry,
        featured: gem,
        celestial: 'star:104756',
        previousView: sky.opening.view,
        marker: true,
        framed: false,
        centeredRadiant: false,
        guides: {
          mode: 'selected',
          names: true,
          starNames: true,
          planetNames: false,
          radiant: true,
          shower: false,
          opacity: 0.35,
        },
      },
    },
  }
  const result = validateSnapshot(input)
  assert(result.ok && result.value.kind === 'recovery')
  expect(result.value).toEqual(input)
  expect(result.value.previous?.flight.entry.id).not.toBe(
    result.value.investigation.flight.entry.id,
  )
  expect(result.value.observation.utcMs).not.toBe(result.value.investigation.flight.utcMs)
  expect(result.value.investigation.recovery.endOffsetMs).toBe(
    candidate.investigation.recovery.endOffsetMs,
  )
  drafts.length = 0
  expect(result.value.investigation.drafts[0]?.text).toBe('6')
  expect(result.value.investigation.flight.trial).toBeNull()
  expect(Object.isFrozen(result.value.investigation.drafts[0])).toBe(true)
  expect(Object.isFrozen(result.value.observation.navigation?.guides)).toBe(true)
  // A catalog selection can outlive its observing window. Keep only a
  // recognized ID in private navigation, including while in a study.
  for (const celestial of ['comet:neowise', 'comet:hale-bopp', 'comet:mcnaught', 'comet:unknown']) {
    const saved = {
      ...input,
      observation: {
        ...input.observation,
        navigation: { ...input.observation.navigation, celestial },
      },
    }
    const restored = validateSnapshot(saved)
    if (celestial === 'comet:unknown') expect(restored).toMatchObject(invalid)
    else {
      assert(restored.ok)
      expect(restored.value.observation.navigation?.celestial).toBe(celestial)
    }
  }
  const stale = { ...prior, compatibility: { ...prior.compatibility, empirical: 999 } }
  expect(
    validateSnapshot({ ...input, previous: { ...input.previous, flight: stale } }),
  ).toMatchObject(incompatible)
})

it('rejects wrong return chains, expired pre-roll, impossible time, mixed identity and stale science', () => {
  const train = sampleWorkspace(sky, 'train')
  assert(train.kind === 'train')
  const investigation = train.investigation
  const empirical = sampleFlight(sky)
  for (const patch of [
    { kind: 'observation' },
    { kind: 'recovery' },
    { investigation: null },
    { scenario: { ...sky, sky: { ...sky.sky, seed: 12 } } },
    { investigation: { ...investigation, train: { ...investigation.train, enabled: false } } },
    {
      investigation: {
        ...investigation,
        flight: { ...empirical, compatibility: flightCompatibility(sky, empirical, true) },
      },
    },
    { investigation: { ...investigation, train: { ...investigation.train, entryId: 'other' } } },
    {
      investigation: {
        ...investigation,
        drafts: [{ editor: 'recovery', field: 'response', text: '5' }],
      },
    },
    { observation: { ...base.observation, earliestUtcMs: start - 1 } },
    { observation: { ...base.observation, utcMs: start - 1 } },
    { observation: { ...base.observation, utcMs: Number.MAX_VALUE } },
    { observation: { ...base.observation, rate: 120 } },
    { observation: { ...base.observation, view: investigation.flight.view } },
    { observation: { ...base.observation, playing: true } },
    { worker: {} },
  ])
    expect(validateSnapshot({ ...train, ...patch })).toMatchObject(invalid)
  expect(
    validateSnapshot({
      ...train,
      investigation: { ...investigation, train: { ...investigation.train, version: 999 } },
    }),
  ).toMatchObject(incompatible)
  expect(resolveScenario(sky).ok).toBe(true)
})

it('rejects misfiled or repeated drafts, accessors, runtime fields and nontext values', () => {
  const draft = { editor: 'activity', field: 'seed', text: 'bad input' }
  const get = vi.fn()
  const field = Object.defineProperty({ ...draft }, 'text', { get })
  const parse = (drafts: unknown[]) =>
    validateSnapshot({ ...base, observation: { ...base.observation, drafts } })
  expect(parse([draft]).ok).toBe(true)
  for (const bad of [
    [draft, draft],
    [field],
    [{ ...draft, text: 6 }],
    [{ ...draft, editor: 'experiment' }],
    [{ ...draft, field: '' }],
    [{ ...draft, focus: true }],
    Array.from({ length: 1 }),
  ])
    expect(parse(bad)).toMatchObject(invalid)
  expect(get).not.toHaveBeenCalled()
})
