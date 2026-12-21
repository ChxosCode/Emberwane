import { expect, it } from 'vitest'
import { createReplay } from './transport'

it('clamps to this opening and sets a precise stop for paused playback', () => {
  const replay = createReplay()
  expect(replay.start(0, false)).toBeNull()
  expect(replay.active).toBe(false)
  expect(replay.start(4000.125, false)).toEqual({ fromMs: 0, pauseAtMs: 4000.125 })
  replay.sample(4000)
  expect(replay.active).toBe(true)
  replay.sample(4000.125)
  expect(replay.active).toBe(false)
})

it('anchors the same fifteen seconds across mode changes and held frames', () => {
  const replay = createReplay()
  for (const playing of [false, true]) {
    expect(replay.start(42000.75, playing)).toEqual({
      fromMs: 27000.75,
      pauseAtMs: playing ? null : 42000.75,
    })
    for (const ms of [27000.75, 31520, 31520, 31520, 42000.5]) {
      replay.sample(ms)
      expect(replay.active).toBe(true)
    }
    expect(replay.start(42000.5, true)).toBeNull()
    replay.sample(playing ? 42023 : 42000.75)
    expect(replay.active).toBe(false)
  }
})

it('lets a new scene or deliberate seek cancel the previous destination', () => {
  const replay = createReplay()
  replay.start(42000, false)
  replay.cancel()
  expect(replay.active).toBe(false)
  expect(replay.start(15000, true)).toEqual({ fromMs: 0, pauseAtMs: null })
})

it('restores the original acceleration exactly once at the endpoint or on cancellation', () => {
  const replay = createReplay()
  replay.start(42000.75, false, 600)
  expect(replay.sample(42000.5)).toBeNull()
  expect(replay.sample(42000.75)).toBe(600)
  expect(replay.cancel()).toBeNull()
  replay.start(5600, true, 60)
  expect(replay.start(3000, true, 10)).toBeNull()
  expect(replay.cancel()).toBe(60)
  expect(replay.sample(5600)).toBeNull()
})
