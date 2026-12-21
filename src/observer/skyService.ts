import { ref, shallowRef, type InjectionKey } from 'vue'
import type { AuthoredSky } from './authoredSky'
import { createAuthoredReports, type AuthoredReports } from './authoredReports'
import { sameSettings } from './sameSettings'
import { geminidShower, prepareShower, showerKey } from '../simulation/showers'
import {
  skyStamp,
  type Command,
  type Configuration,
  type ExposurePriority,
  type Job,
  type Reply,
  type Response,
} from './skyProtocol'
import {
  isCalculationFailure,
  type CalculationFailure,
  calculationFailure,
} from './calculationFailure'
import { validateSkyResponse } from './skyValidation'

interface Request {
  job: Job
  stamp: string
  complete: (result: Response) => void
  fail: (issue: CalculationFailure) => void
  progress: ((fraction: number) => void) | undefined
  restart: (() => void) | undefined
  last: number
}

export type CancelSkyRequest = (() => void) & { promote?: (priority: ExposurePriority) => void }

// One owner for the life of a Sky Map. The worker is lazy, so empirical
// playback needs no worker unless a report is requested.
export function createSkyService() {
  let config: Configuration | null = null
  let owner: Worker | null = null
  let serial = 0
  let generation = 0
  const terrainRevision = ref(0)
  // Authored solutions stay on the observer side of the worker boundary.
  const composition = shallowRef<AuthoredReports | null>(null)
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
  function configure(next: Configuration | null, authored?: AuthoredSky) {
    const previous = composition.value
    if (!next || !authored?.events.length) composition.value = null
    else if (
      previous?.sky !== authored ||
      previous.terrain !== next.terrain ||
      !sameSettings(previous.site, next.site)
    )
      composition.value = createAuthoredReports(authored, { ...next.site }, next.terrain)
    if (next)
      next = {
        ...next,
        site: { ...next.site },
        shower: prepareShower(next.shower ?? geminidShower),
      }
    const changedClaims =
      JSON.stringify(config?.excluded ?? []) !== JSON.stringify(next?.excluded ?? [])
    const a = config?.site,
      b = next?.site
    if (
      changedClaims ||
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
    if (changedClaims) terrainRevision.value++
  }

  // Dispatch can fail before the caller has installed its cancel function.
  // Detach this batch immediately, then settle each still-live job once.
  function interrupt(issue: CalculationFailure = 'interrupted') {
    retire()
    const interrupted = [...requests.values()]
    requests.clear()
    queueMicrotask(() => {
      for (const current of interrupted) current.fail(issue)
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
      if (owner !== worker || !config) return
      if (!data || !Number.isSafeInteger(data.id)) return interrupt('invalid')
      const request = requests.get(data.id)
      if (!request) return
      // A known job can fail independently. Never let a malformed report
      // retire a working playback request in the same worker.
      const reject = (issue: CalculationFailure) => {
        requests.delete(data.id)
        if ('progress' in data) {
          try {
            worker.postMessage({ cancel: data.id } satisfies Command)
          } catch {
            interrupt()
          }
        }
        request.fail(issue)
      }
      if (
        data.stamp !== request.stamp ||
        Number('progress' in data) + Number('error' in data) + Number('kind' in data) !== 1
      )
        return reject('invalid')
      if ('progress' in data) {
        if (!Number.isFinite(data.progress) || data.progress < 0 || data.progress > 1)
          return reject('invalid')
        if (data.progress > request.last) {
          request.last = data.progress
          request.progress?.(data.progress)
        }
        return
      }
      if ('error' in data) return reject(isCalculationFailure(data.issue) ? data.issue : 'invalid')
      requests.delete(data.id)
      try {
        validateSkyResponse(config, request.job, data, terrainRevision.value)
        request.complete(data)
      } catch (error) {
        request.fail(calculationFailure(error) === 'resources' ? 'resources' : 'invalid')
      }
    }
    worker.onerror = worker.onmessageerror = (event: Event) => {
      event?.preventDefault?.()
      if (owner === worker) interrupt()
    }
    worker.postMessage({
      init: config,
      generation,
      revision: terrainRevision.value,
    } satisfies Command)
    return worker
  }

  // Retrying one lengthy operation must not strand the other two consumers
  // of this shared worker. The retained jobs contain inputs only.
  function restart() {
    retire()
    try {
      for (const [id, request] of requests) {
        request.last = 0
        request.restart?.()
        start().postMessage({ id, job: request.job } satisfies Command)
      }
    } catch {
      interrupt()
    }
  }

  function request(
    job: Job,
    complete: Request['complete'],
    fail: Request['fail'],
    progress?: Request['progress'],
    onRestart?: Request['restart'],
  ): CancelSkyRequest {
    // Preserve the original inputs for a later retry or shared restart.
    if (job.kind === 'report')
      job = {
        kind: 'report',
        request: {
          ...job.request,
          conditions: { ...job.request.conditions },
          site: { ...job.request.site },
        },
      }
    else if (job.kind === 'local') job = { kind: 'local', entries: [...job.entries] }
    else job = { ...job, known: [...job.known] }
    const id = ++serial
    const revision = generation
    let canceled = false
    requests.set(id, {
      job,
      stamp: config ? skyStamp(config, job, generation, terrainRevision.value) : '',
      complete,
      progress,
      last: 0,
      restart: onRestart,
      fail: (issue) => {
        if (!canceled && generation === revision) fail(issue)
      },
    })
    try {
      start().postMessage({ id, job } satisfies Command)
    } catch {
      interrupt(owner ? 'interrupted' : 'unavailable')
    }
    const cancel: CancelSkyRequest = () => {
      canceled = true
      if (!requests.delete(id)) return
      try {
        owner?.postMessage({ cancel: id } satisfies Command)
      } catch {
        interrupt()
      }
    }
    cancel.promote = (priority) => {
      const active = requests.get(id)
      if (!active || active.job.kind !== 'exposure' || active.job.priority === priority) return
      active.job = { ...active.job, priority }
      try {
        owner?.postMessage({ promote: id, priority } satisfies Command)
      } catch {
        interrupt()
      }
    }
    return cancel
  }
  return {
    configure,
    request,
    restart,
    close,
    terrainRevision,
    composition,
    get generation() {
      return generation
    },
  }
}
export type SkyService = ReturnType<typeof createSkyService>
export const skyServiceKey: InjectionKey<SkyService> = Symbol('Sky calculations')
