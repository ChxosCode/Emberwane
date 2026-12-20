import { assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { summarizeCheckpoint, validateCheckpoint, validateScenarioRecord } from './contracts'
import { describeUnavailable, sameStoredData } from './unavailable'
import { sampleWorkspace } from './workspaceFixture'

const scenario = guideScenario()
const parent = {
  id: 'winter',
  revision: 'saved',
  name: 'Winter',
  createdAt: 1,
  modifiedAt: 2,
  scenario,
}
const checkpoint = {
  owner: parent.id,
  revision: 'private',
  workspaceId: 'active',
  version: 2,
  modifiedAt: 3,
  snapshot: sampleWorkspace(scenario, 'flight'),
}

it('restricts the review to safe metadata, even without a usable revision or timestamp', () => {
  const malformed = { owner: null, modifiedAt: NaN, snapshot: { draft: 'private' } }
  const review = describeUnavailable(null, malformed, null)
  assert(review.ok)
  expect(review.value).toStrictEqual({
    owner: null,
    name: null,
    reason: 'invalid',
    modifiedAt: null,
  })
  expect(Object.isFrozen(review.value)).toBe(true)
  expect(describeUnavailable(parent.id, { ...checkpoint, version: 999 }, parent)).toStrictEqual({
    ok: true,
    value: { owner: parent.id, name: 'Winter', reason: 'incompatible', modifiedAt: 3 },
  })
})

it('allows a review on a failed full crossing check even when discovery succeeded', () => {
  const { snapshot } = checkpoint
  assert(snapshot.kind === 'flight')
  const { flight } = snapshot.investigation
  const entry = { ...flight.entry, utcMs: flight.entry.utcMs + 1 }
  const copy = {
    ...checkpoint,
    snapshot: {
      ...snapshot,
      investigation: { ...snapshot.investigation, flight: { ...flight, entry } },
    },
  }
  expect(summarizeCheckpoint(copy, parent).ok).toBe(true)
  expect(describeUnavailable(parent.id, copy, parent)).toMatchObject({
    ok: true,
    value: { reason: 'invalid' },
  })
})

it('refuses valid work, misfiled work, missing or unreadable skies and ambiguous data', () => {
  const broken = { ...checkpoint, version: 999 }
  for (const result of [
    describeUnavailable(parent.id, checkpoint, parent),
    describeUnavailable(null, broken, null),
    describeUnavailable(parent.id, broken, undefined),
    describeUnavailable(parent.id, broken, { ...parent, scenario: {} }),
    describeUnavailable(parent.id, { ...broken, payload: new Map() }, parent),
  ])
    expect(result.ok).toBe(false)
})

it('compares every stored field even when JSON would erase a difference', () => {
  const original = { ...checkpoint, version: 999, draft: [null], value: -0 }
  expect(sameStoredData(original, structuredClone(original))).toBe(true)
  const sparse: unknown[] = []
  sparse.length = 1
  for (const change of [
    { hidden: undefined },
    { draft: [NaN] },
    { draft: [undefined] },
    { draft: sparse },
    { draft: { 0: null, length: 1 } },
    { value: 0 },
  ])
    expect(sameStoredData(original, { ...original, ...change })).toBe(false)

  const cyclic: unknown[] = []
  cyclic.push(cyclic)
  expect(sameStoredData(cyclic, structuredClone(cyclic))).toBe(false)
  const getter = vi.fn(() => 'private')
  const accessor = Object.defineProperty({}, 'data', { get: getter })
  expect(sameStoredData(accessor, accessor)).toBe(false)
  expect(getter).not.toHaveBeenCalled()
})

it('never exposes fields or revision strings from corrupt storage in a read error', () => {
  const compatibility = { ...scenario.compatibility, generator: 'private' }
  const sky = validateScenarioRecord(
    { ...parent, scenario: { ...scenario, compatibility } },
    parent.id,
  )
  const work = validateCheckpoint(
    {
      ...checkpoint,
      snapshot: { ...checkpoint.snapshot, private: 'secret' },
    },
    parent.id,
  )
  expect(sky).toMatchObject({ ok: false, reason: 'incompatible' })
  expect(work).toMatchObject({ ok: false, reason: 'invalid' })
  expect(JSON.stringify([sky, work])).not.toMatch(/private|secret|workspace\./)
})
