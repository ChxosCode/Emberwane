import { skyStamp, type Command, type Configuration } from './skyProtocol'
import { createSkyScheduler } from './skyScheduler'
import { createSkyTasks } from './skyTasks'

// The live sky, local ranking and all-sky statistics share one solver and
// cache. Yield to worker messages between short batches, including in Safari.
let config: Configuration
let generation: number, revision: number
let run: ReturnType<typeof createSkyTasks>
const queue = createSkyScheduler((reply) => postMessage(reply))
const channel = new MessageChannel()
let scheduled = false
function schedule() {
  if (scheduled || !queue.pending) return
  scheduled = true
  channel.port2.postMessage(null)
}
channel.port1.onmessage = () => {
  scheduled = false
  queue.slice()
  schedule()
}
self.onmessage = ({ data }: MessageEvent<Command>) => {
  if ('init' in data) {
    config = data.init
    generation = data.generation
    revision = data.revision
    run = createSkyTasks(config, revision)
  } else if ('terrain' in data) {
    if (data.revision <= revision) return
    revision = data.revision
    queue.cancelReports()
    config = { ...config, terrain: data.terrain }
    run.replaceTerrain(data.terrain, revision)
  } else if ('cancel' in data) queue.cancel(data.cancel)
  else if ('promote' in data) queue.promote(data.promote, data.priority)
  else {
    const { id, job } = data
    const priority = job.kind === 'exposure' ? (job.priority ?? 'current') : job.kind
    queue.add(id, skyStamp(config, job, generation, revision), priority, run(job))
    schedule()
  }
}
