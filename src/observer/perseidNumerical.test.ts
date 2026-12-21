import { expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { perseidDefinition as frozen } from '../simulation/showers/perseidDefinition'
import { perseidNumericalDefinition as per } from '../simulation/showers/perseidNumerical'
import { showerKey } from '../simulation/showers'
import { observeMaterial } from '../simulation/visibility/materialStudy'
import { defaultConditions } from '../simulation/visibility/environment'
import { createSkyTasks } from './skyTasks'
import { clearHorizon } from './terrain'

const startMs = Date.UTC(2026, 7, 13, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const config = {
  shower: per,
  site,
  seed: 837294,
  model: 'thermal',
  profile: 'reference',
  structure: 'intact',
  terrain: clearHorizon,
} as const
function finish<T>(it: Generator<number, T>) {
  let result = it.next()
  while (!result.done) result = it.next()
  return result.value
}

it('keeps PER worker pages and rankings independent of canceled work and rejects the previous revision', () => {
  const tasks = createSkyTasks(structuredClone(config))
  const request = {
    ...config,
    showerKey: showerKey(per),
    startMs,
    minimumMg: 10,
    conditions: defaultConditions,
  }
  expect(() =>
    tasks({ kind: 'report', request: { ...request, showerKey: showerKey(frozen) } }).next(),
  ).toThrow(/configurations differ/)
  const reportJob = { kind: 'report', request } as const
  const pending = tasks(reportJob)
  expect(pending.next().done).toBe(false)
  // Exposure takes priority and may reuse already computed particles.
  const exposure = {
    kind: 'exposure',
    startMs: startMs + 2000,
    endMs: startMs + 3000,
    minimumMg: 0.022,
  } as const
  const page = finish(tasks({ ...exposure, known: [] }))
  if (page.kind !== 'exposure') throw new Error('Expected exposure')
  const local = createArrivals(config.seed, per).between(
    startMs,
    startMs + 3000,
    entryRegion(site, 150),
  )
  expect(page.window.ids).toContain(local[0]!.id)
  const known = finish(tasks({ ...exposure, known: page.window.ids }))
  expect(known).toEqual({ kind: 'exposure', window: { ...page.window, traces: [] } })
  // Drop the incomplete iterator, just as the worker does on cancellation.
  const first = finish(tasks(reportJob))
  const cached = finish(tasks(reportJob))
  if (first.kind !== 'report' || cached.kind !== 'report') throw new Error('Expected report')
  expect(cached.report).toBe(first.report)
  const fresh = createSkyTasks(config)
  expect(finish(fresh(reportJob))).toEqual(first)
  expect(finish(tasks({ kind: 'local', entries: local }))).toEqual({
    kind: 'local',
    entryId: local[0]!.id,
    intensity: expect.any(Number),
  })
}, 20000)

it('uses the requested shower for discovery and material comparisons', () => {
  const w = { ...config, startMs: startMs + 2100, endMs: startMs + 2200 }
  expect(() => observeMaterial({ ...w, shower: frozen }, 'reference')).toThrow(/unsupported/)
  const actual = observeMaterial(w, 'reference')
  expect(actual.crossings.has('PER.1.v1.837294.stream.2ydbk0.-41.0.0')).toBe(true)
  expect([...actual.crossings.keys()].every((id) => id.startsWith('PER.1.'))).toBe(true)
}, 15000)
