import { expect, it } from 'vitest'
import { SolverLimitError } from '../simulation/physics/solverLimit'
import type { Reply, Response } from './skyProtocol'
import { createSkyScheduler } from './skyScheduler'

function fixture() {
  let now = 0
  const replies: Reply[] = []
  const turns: number[] = []
  const queue = createSkyScheduler(
    (reply) => replies.push(reply),
    () => now,
  )
  function* task(id: number, fractions: number[]): Generator<number, Response> {
    for (const value of fractions) {
      turns.push(id)
      now += 14
      yield value
    }
    return { kind: 'local', entryId: null }
  }
  const add = (
    id: number,
    priority: Parameters<typeof queue.add>[2],
    values: number[] = Array(12).fill(0),
  ) => queue.add(id, 'stamp-' + id, priority, task(id, values))
  return { queue, replies, turns, add }
}

it('advances each explicit request in turn despite continual next-page work', () => {
  const { queue, turns, add } = fixture()
  add(1, 'next')
  add(2, 'report')
  add(3, 'local')
  for (let i = 0; i < 12; i++) queue.slice()
  expect(turns).toEqual([1, 1, 1, 2, 1, 1, 1, 3, 1, 1, 1, 2])
})

it('promotes an in-progress exposure without replacing its iterator or sacrificing a waiting report', () => {
  const { queue, turns, add, replies } = fixture()
  add(1, 'speculative', [0, 0])
  queue.slice()
  add(2, 'report')
  queue.slice()
  queue.promote(1, 'current')
  queue.slice()
  queue.slice()
  queue.slice()
  expect(turns).toEqual([1, 2, 1, 2])
  expect(replies).toEqual([{ id: 1, stamp: 'stamp-1', kind: 'local', entryId: null }])
})

it('cancels queued discovery and retires just the obsolete reports on a terrain change', () => {
  const { queue, turns, add, replies } = fixture()
  add(1, 'report')
  add(2, 'local', [0.1])
  add(3, 'current')
  queue.cancel(3)
  queue.slice()
  queue.cancelReports()
  while (queue.pending) queue.slice()
  expect(turns).toEqual([1, 2])
  expect(replies).toEqual([{ id: 2, stamp: 'stamp-2', kind: 'local', entryId: null }])
})

it('reports real progress, never repeats checkpoints and isolates a solver limit to its own request', () => {
  const { queue, replies, add } = fixture()
  add(1, 'report', [0, 0, 0.05, 0.05, 0.04, 0.1])
  function* fail(): Generator<number, Response> {
    yield 0
    throw new SolverLimitError('step-limit', 'incomplete')
  }
  queue.add(2, 'current', 'current', fail())
  while (queue.pending) queue.slice()
  expect(replies).toEqual([
    { id: 2, stamp: 'current', issue: 'step-limit', error: expect.stringContaining('incomplete') },
    { id: 1, stamp: 'stamp-1', progress: 0.05 },
    { id: 1, stamp: 'stamp-1', progress: 0.1 },
    { id: 1, stamp: 'stamp-1', kind: 'local', entryId: null },
  ])
})
