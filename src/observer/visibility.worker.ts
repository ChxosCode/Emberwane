import { createSkyTasks } from './skyTasks'
import type { Command, Job, Reply, Response } from './skyProtocol'

// The live sky, local ranking and all-sky statistics share one solver and
// cache. Yield to worker messages between short batches, including in Safari.
let run: ReturnType<typeof createSkyTasks>
const jobs = new Map<
  number,
  {
    kind: Job['kind']
    iterator: Generator<number, Response>
    lastProgress: number
    lastSignal: number
  }
>()
const channel = new MessageChannel()
let scheduled = false
function schedule() {
  if (scheduled || !jobs.size) return
  scheduled = true
  channel.port2.postMessage(null)
}
const send = (reply: Reply) => postMessage(reply)
const priority = { exposure: 0, local: 1, report: 2 }
channel.port1.onmessage = () => {
  scheduled = false
  const first = [...jobs].sort((a, b) => priority[a[1].kind] - priority[b[1].kind])[0]
  if (!first) return
  const [id, task] = first
  try {
    const until = performance.now() + 14
    do {
      const result = task.iterator.next()
      if (result.done) {
        jobs.delete(id)
        // Keep the worker's cached knots intact. Only absent viewport traces
        // are cloned. A subsequent seek or report can reuse the same solution.
        send({ id, ...result.value })
        break
      }
      // Only long-running requests need progress signals. They refresh the
      // stall monitor for exposure and ranking without flooding the main thread.
      if (
        result.value > task.lastProgress &&
        (task.kind === 'report'
          ? result.value - task.lastProgress >= 0.03
          : performance.now() - task.lastSignal >= 1000)
      ) {
        task.lastSignal = performance.now()
        task.lastProgress = result.value
        send({ id, progress: result.value })
      }
    } while (performance.now() < until)
  } catch (error) {
    jobs.delete(id)
    send({ id, error: String(error) })
  }
  schedule()
}
let revision = 0
self.onmessage = ({ data }: MessageEvent<Command>) => {
  if ('init' in data) run = createSkyTasks(data.init)
  else if ('terrain' in data) {
    if (data.revision <= revision) return
    revision = data.revision
    for (const [id, task] of jobs) {
      if (task.kind === 'report') jobs.delete(id)
    }
    run.replaceTerrain(data.terrain)
  } else if ('cancel' in data) jobs.delete(data.cancel)
  else {
    jobs.set(data.id, {
      kind: data.job.kind,
      iterator: run(data.job),
      lastProgress: 0,
      lastSignal: performance.now(),
    })
    schedule()
  }
}
