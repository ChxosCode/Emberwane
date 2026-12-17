import { ref, type InjectionKey } from 'vue'
import { geminidShower, prepareShower, showerKey } from '../simulation/showers'
import type { Command, Configuration, Job, Reply, Response } from './skyProtocol'

interface Request {
  job: Job
  complete: (result: Response) => void
  fail: () => void
  progress: ((fraction: number) => void) | undefined
}

// Check the response envelope before a malformed message can replace a
// complete page, rank or report with a partial result.
function matches(job: Job, reply: Response) {
  if (job.kind === 'report')
    return (
      reply.kind === 'report' &&
      reply.report?.startMs === job.request.startMs &&
      Array.isArray(reply.report.candidates)
    )
  if (job.kind === 'exposure')
    return (
      reply.kind === 'exposure' &&
      reply.window?.startMs === job.startMs &&
      reply.window.endMs === job.endMs &&
      Array.isArray(reply.window.ids) &&
      Array.isArray(reply.window.traces)
    )
  return (
    reply.kind === 'local' &&
    (reply.entry === null || job.entries.some((entry) => entry.id === reply.entry?.id))
  )
}

// One owner for the life of a Sky Map. The worker is lazy, so empirical
// playback needs no worker unless a report is requested.
export function createSkyService() {
  let config: Configuration | null = null
  let owner: Worker | null = null
  let serial = 0
  let generation = 0
  const terrainRevision = ref(0)
  const requests = new Map<number, Request>()

  function retire() {
    const previous = owner
    owner = null
    previous?.terminate()
  }
  function close() {
    generation++
    retire()
    requests.clear()
  }
  function configure(next: Configuration | null) {
    if (next?.shower) next = { ...next, shower: prepareShower(next.shower) }
    const a = config?.site,
      b = next?.site
    if (
      config?.model !== next?.model ||
      showerKey(config?.shower ?? geminidShower) !== showerKey(next?.shower ?? geminidShower) ||
      config?.profile !== next?.profile ||
      config?.structure !== next?.structure ||
      config?.seed !== next?.seed ||
      a?.latitudeDeg !== b?.latitudeDeg ||
      a?.longitudeDeg !== b?.longitudeDeg ||
      a?.elevationM !== b?.elevationM
    )
      close()
    else if (next && config && next.terrain !== config.terrain) {
      // A change of horizon only invalidates visibility. Keep numerical
      // traces, geometric rankings and the playback buffer in flight.
      config = next
      for (const [id, request] of requests) {
        if (request.job.kind === 'report') requests.delete(id)
      }
      try {
        owner?.postMessage({
          terrain: next.terrain,
          revision: terrainRevision.value + 1,
        } satisfies Command)
      } catch {
        interrupt()
      }
      terrainRevision.value++
      return
    }
    config = next
  }

  // Dispatch can fail before the caller has installed its cancel function.
  // Detach this batch immediately, then settle each still-live job once.
  function interrupt() {
    retire()
    const interrupted = [...requests.values()]
    requests.clear()
    queueMicrotask(() => {
      for (const current of interrupted) current.fail()
    })
  }
  function start() {
    if (owner) return owner
    if (!config) throw new Error('Inactive sky')
    const worker = new Worker(new URL('./visibility.worker.ts', import.meta.url), {
      type: 'module',
    })
    owner = worker
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (owner !== worker) return
      if (!data || !Number.isInteger(data.id)) return interrupt()
      const request = requests.get(data.id)
      if (!request) return
      if ('progress' in data) {
        if (!Number.isFinite(data.progress) || data.progress < 0 || data.progress > 1)
          return interrupt()
        request.progress?.(data.progress)
        return
      }
      if (!('error' in data) && !matches(request.job, data)) return interrupt()
      requests.delete(data.id)
      if ('error' in data) request.fail()
      else request.complete(data)
    }
    worker.onerror = worker.onmessageerror = (event: Event) => {
      event?.preventDefault?.()
      if (owner === worker) interrupt()
    }
    worker.postMessage({ init: config } satisfies Command)
    return worker
  }

  // Retrying one lengthy operation must not strand the other two consumers
  // of this shared worker. The retained jobs contain inputs only.
  function restart() {
    retire()
    try {
      for (const [id, { job }] of requests) start().postMessage({ id, job } satisfies Command)
    } catch {
      interrupt()
    }
  }

  function request(
    job: Job,
    complete: Request['complete'],
    fail: Request['fail'],
    progress?: Request['progress'],
  ) {
    const id = ++serial
    const revision = generation
    let canceled = false
    requests.set(id, {
      job,
      complete,
      progress,
      fail: () => {
        if (!canceled && generation === revision) fail()
      },
    })
    try {
      start().postMessage({ id, job } satisfies Command)
    } catch {
      interrupt()
    }
    return () => {
      canceled = true
      if (!requests.delete(id)) return
      try {
        owner?.postMessage({ cancel: id } satisfies Command)
      } catch {
        interrupt()
      }
    }
  }
  return {
    configure,
    request,
    restart,
    close,
    terrainRevision,
    get generation() {
      return generation
    },
  }
}
export type SkyService = ReturnType<typeof createSkyService>
export const skyServiceKey: InjectionKey<SkyService> = Symbol('Sky calculations')
