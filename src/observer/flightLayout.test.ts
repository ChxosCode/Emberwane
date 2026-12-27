import { describe, expect, it } from 'vitest'
import { flightLayout, graphSeparate, toggleDock, toggleGraphSize } from './flightLayout'

describe('Flight graph placement', () => {
  it('starts hidden and attached for a fresh inspection', () => {
    const state = flightLayout()
    expect(state.shown).toBe(false)
    state.shown = true
    expect(graphSeparate(state)).toBe(false)
    toggleGraphSize(state, 'large')
    expect(graphSeparate(state)).toBe(true)
    expect(state.detached).toBe(false)
    toggleGraphSize(state, 'large')
    expect(graphSeparate(state)).toBe(false)
  })

  it('keeps explicit detachment through size changes without altering analysis', () => {
    const state = flightLayout()
    state.graphRange = [913, 1380]
    state.metric = 'height'
    state.shown = true
    state.folded = true
    toggleGraphSize(state, 'large')
    toggleDock(state)
    expect(state.graphSize).toBe('large')
    for (const size of ['large', 'tiny', 'tiny', 'large'] as const) {
      toggleGraphSize(state, size)
      expect(graphSeparate(state)).toBe(true)
    }
    toggleDock(state)
    expect(state).toEqual({
      ...flightLayout(),
      shown: true,
      folded: true,
      metric: 'height',
      graphRange: [913, 1380],
    })
  })
})

it('keeps pin intent independent from visibility, prior placement and deliberate docking', () => {
  const state = flightLayout(true)
  toggleDock(state)
  state.pinned = true
  expect(graphSeparate(state)).toBe(false)
  state.shown = false
  expect(state.pinned).toBe(true)
  state.shown = true
  state.pinned = false
  expect(graphSeparate(state)).toBe(true)
  state.pinned = true
  toggleDock(state)
  expect(state).toEqual(flightLayout(true))
  state.pinned = true
  toggleGraphSize(state, 'large')
  expect(state.pinned).toBe(false)
  expect(graphSeparate(state)).toBe(true)
})
