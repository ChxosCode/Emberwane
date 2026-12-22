import { expect, it, vi } from 'vitest'
import { compositionEntries, compositionOrigin, trackGeometry } from './compositionTrack'
import { start, jobs } from '../../observer/observerTestHarness'
import { prepareAuthored } from '../../observer/authoredSky'
import { winterSky } from '../../observer/winterSky'

async function winter() {
  const app = await start()
  // Use the current landscape so this test only needs the flight workers.
  const scenario = winterSky()
  expect(app.authoring.epoch()).toEqual(scenario.sky.epochUtcMs)
  const pending = prepareAuthored(
    scenario.meteors,
    scenario.sky.epochUtcMs,
    new AbortController().signal,
  )
  for (let i = 0; i < scenario.meteors!.length; i++) {
    jobs.shift()!.reply()
    await Promise.resolve()
  }
  app.authored.value = await pending
  expect(app.authoring.events.value).toHaveLength(3)
  return app
}

it('anchors each entry to the configured opening and falls back to the fixed start', async () => {
  const app = await winter()
  const origin = app.authoring.epoch()!
  const current = winterSky()
  const opening = { ...current.opening, time: { kind: 'relative' as const, offsetMs: 12300 } }
  expect(compositionOrigin(origin, null)).toBe(origin)
  expect(compositionOrigin(origin, opening)).toBe(origin + 12300)
  const items = compositionEntries(app.authoring.events.value, compositionOrigin(origin, opening))
  expect(items.map((e) => e.mass)).toEqual(['100 mg', '15 g', '1 kg'])
  expect(items.map((e) => e.stamp)).toEqual(['-7.200 s', '-1.500 s', '+5.500 s'])
  expect(items.map((e) => e.facts.rule)).toEqual([
    'Fixed UTC',
    '+10.800 s from start',
    '+17.800 s from start',
  ])
  const graph = trackGeometry(items, 330)
  expect(graph.start).toEqual(-7200)
  expect(graph.at(-7200)).toEqual(0)
  expect(graph.at(100000)).toBeGreaterThan(1)
  expect(graph.groups).toHaveLength(3)
})

it('groups nearby and simultaneous entries while keeping every named entry selectable', async () => {
  const app = await winter()
  const events = compositionEntries(app.authored.value.events, app.authoring.epoch()!)
  const primary = events[1]!
  const crowded = Array.from({ length: 32 }, (_, n) => ({
    ...primary,
    id: `authored:entry-${n}` as const,
    offset: n < 3 ? 0 : n,
  }))
  const small = trackGeometry(crowded, 220)
  expect(small.groups).toHaveLength(1)
  expect(small.groups[0]!.entries.map((i) => i.id)).toEqual(crowded.map((i) => i.id))
  const expanded = trackGeometry(events, 340)
  expect(expanded.end).toBe(22000)
  expect(expanded.groups).toHaveLength(3)
  expect(trackGeometry([], 0).groups).toEqual([])
})

it('returns directly to the navigator after a cancelled edit, rename, duplicate and removal', async () => {
  const app = await winter()
  const actions = app.authoring
  app.playing.value = false
  const original = actions.events.value[1]!
  const returned = vi.fn()
  const at = actions.cursor()
  expect(actions.fromNavigator(original, 'edit', returned)).toBe(true)
  actions.cancel()
  expect(returned).toHaveBeenLastCalledWith(original.definition.id)
  expect(actions.state.page).toBeNull()
  expect(actions.cursor()).toEqual(at)
  expect(actions.fromNavigator(original, 'rename', returned)).toBe(true)
  actions.state.name = 'Veil'
  await actions.confirm()
  expect(actions.state.page).toBeNull()
  expect(returned).toHaveBeenLastCalledWith(original.definition.id)
  const renamed = app.authored.value.find(original.entry.id)!
  expect(renamed.definition.name).toBe('Veil')
  expect(actions.fromNavigator(renamed, 'duplicate', returned)).toBe(true)
  const edit = actions.state.edit!
  const prepared = prepareAuthored(
    [...edit.previous.definitions, edit.base],
    actions.epoch()!,
    new AbortController().signal,
    edit.previous,
  )
  jobs.shift()!.reply()
  actions.applyPlacement(edit, edit.base, await prepared)
  expect(actions.state.page).toBeNull()
  expect(returned).toHaveBeenLastCalledWith(edit.base.id)
  const duplicate = app.authored.value.find(edit.base.id)!
  expect(actions.fromNavigator(duplicate, 'remove', returned)).toBe(true)
  await actions.confirm()
  expect(returned).toHaveBeenLastCalledWith(null)
  expect(returned).toHaveBeenCalledTimes(4)
  expect(actions.state.page).toBeNull()
  expect(actions.fromNavigator(duplicate, 'remove', returned)).toBe(false)
  expect(actions.events.value).toHaveLength(3)
})

it('isolates ordinary dialog returns and cancels stale navigator callbacks on sky replacement', async () => {
  const actions = (await winter()).authoring
  const primary = actions.events.value[0]!
  const returned = vi.fn()
  actions.fromNavigator(primary, 'rename', returned)
  actions.reset()
  expect(returned).not.toHaveBeenCalled()
  actions.list()
  actions.edit(primary)
  actions.cancel()
  expect(actions.state.page).toBe('list')
  expect(actions.state.focus).toBe(primary.definition.id)
  expect(returned).not.toHaveBeenCalled()
})
