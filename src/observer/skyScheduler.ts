import { calculationFailure } from './calculationFailure'
import type { ExposurePriority, Reply, Response } from './skyProtocol'

type Priority = ExposurePriority | 'local' | 'report'
interface Task {
  id: number
  stamp: string
  priority: Priority
  iterator: Generator<number, Response>
  lastProgress: number
  lastSignal: number
}

// These are cooperative turns. A single solve can outlast its time slice.
// Regional discovery also yields, before any trajectory has been solved.
export function createSkyScheduler(send: (reply: Reply) => void, now = () => performance.now()) {
  const jobs = new Map<number, Task>()
  let consecutiveNext = 0

  function choose() {
    let next: Task | undefined, user: Task | undefined, speculative: Task | undefined
    for (const task of jobs.values()) {
      if (task.priority === 'current') return task
      if (task.priority === 'next') next ??= task
      else if (task.priority === 'speculative') speculative ??= task
      else user ??= task
    }
    // Reserve at least one turn in four for explicit work. Rotate rankings
    // and reports so that a new search cannot starve a running one.
    if (user && (!next || consecutiveNext >= 3)) {
      consecutiveNext = 0
      jobs.delete(user.id)
      jobs.set(user.id, user)
      return user
    }
    consecutiveNext = user ? consecutiveNext + 1 : 0
    return next ?? speculative
  }

  function slice() {
    const task = choose()
    if (!task) return
    const { id, stamp } = task
    try {
      const until = now() + 14
      do {
        const result = task.iterator.next()
        if (result.done) {
          jobs.delete(id)
          // Keep cached knots on the worker. Only missing traces are cloned.
          send({ id, stamp, ...result.value })
          return
        }
        if (
          result.value > task.lastProgress &&
          (task.priority === 'report'
            ? result.value - task.lastProgress >= 0.03
            : now() - task.lastSignal >= 1000)
        ) {
          task.lastSignal = now()
          task.lastProgress = result.value
          send({ id, stamp, progress: result.value })
        }
      } while (now() < until)
    } catch (error) {
      jobs.delete(id)
      send({ id, stamp, error: String(error), issue: calculationFailure(error) })
    }
  }

  return {
    get pending() {
      return jobs.size > 0
    },
    add(id: number, stamp: string, priority: Priority, iterator: Task['iterator']) {
      jobs.set(id, { id, stamp, priority, iterator, lastProgress: 0, lastSignal: now() })
    },
    promote(id: number, priority: ExposurePriority) {
      const task = jobs.get(id)
      if (task && task.priority !== 'report' && task.priority !== 'local') task.priority = priority
    },
    cancel(id: number) {
      jobs.delete(id)
    },
    cancelReports() {
      for (const [id, task] of jobs) if (task.priority === 'report') jobs.delete(id)
    },
    slice,
  }
}
