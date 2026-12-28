import { expect, it, vi } from 'vitest'
import { createReplay } from '../aurora/transport'
import { motionRange } from './motion'
import { references, type PlateId } from './reference'
import { bookmarks, jump, step } from './transport'

function interval(id: PlateId) {
  return { id, ...motionRange(id) }
}

it('offers only the co-located references in each UTC window, including midnight', () => {
  for (const id of Object.keys(references) as PlateId[]) {
    const scene = interval(id)
    const marks = bookmarks(scene)
    const pair =
      id === 'N3' || id === 'N4' ? ['N3', 'N4'] : id === 'M3' || id === 'M4' ? ['M3', 'M4'] : [id]
    expect(marks.map((m) => m.id)).toEqual(pair)
    for (const m of marks)
      expect(scene.startUtcMs + m.offset).toBe(Date.parse(references[m.id].utc))
  }
  expect(bookmarks(interval('N2'))[0]!.offset).toBe(0)
  expect(bookmarks(interval('M4')).map((m) => m.offset)).toEqual([50 * 60_000, 80 * 60_000])
})

it('uses exact stops and limits keyboard steps at both ends', () => {
  const scene = interval('N4')
  const study = { scene, elapsedMs: 17.125, seek: vi.fn() }
  jump(study, 'M3')
  expect(study.seek).not.toHaveBeenCalled()
  jump(study, 'N3')
  expect(study.seek).toHaveBeenLastCalledWith(15 * 60_000)
  step(study, -1)
  expect(study.seek).toHaveBeenLastCalledWith(0)
  step(study, 1)
  expect(study.seek).toHaveBeenLastCalledWith(60_017.125)
  study.elapsedMs = scene.endUtcMs - scene.startUtcMs - 10
  step(study, 1, true)
  expect(study.seek).toHaveBeenLastCalledWith(scene.endUtcMs - scene.startUtcMs)
})

it('holds the original instant after paused replay at the chosen rate and resumes live replay', () => {
  const playback = createReplay(true)
  const time = 6_000_000.125
  expect(playback.start(time, false, 60)).toEqual({ fromMs: 5_100_000.125, pauseAtMs: time })
  expect(playback.sample(time - 1)).toBeNull()
  expect(playback.sample(time)).toBe(60)
  expect(playback.start(time, true, 600)).toEqual({ fromMs: 0, pauseAtMs: null })
  expect(playback.sample(time + 80)).toBe(600)
  expect(playback.active).toBe(false)
  expect(createReplay().start(time, false, 600)?.fromMs).toBe(time - 15_000)
})
