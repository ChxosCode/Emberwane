import { inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import {
  neighbor,
  neighborStart,
  SEARCH_MINUTES,
  type Search,
  type SkyReport,
  type SkyRequest,
  type ReportSighting,
} from './skyReport'
import { skyServiceKey } from './skyService'
import { useCalculationTiming } from './calculationTiming'
import { solverLimit, type CalculationFailure } from './calculationFailure'

interface Request {
  readonly options: SkyRequest
  readonly search: boolean
  readonly visit: (report: SkyReport) => void
}

export function useSkyReport(
  input: () => SkyRequest | null,
  inspect: (s: ReportSighting, t: number) => void,
  mode: 'live' | 'on-demand' = 'live',
) {
  const report = shallowRef<SkyReport | null>(null)
  const searching = ref(false)
  const notice = ref('')
  const progress = ref(0)
  const minute = ref(0)
  const failed = ref(false)
  const service = inject(skyServiceKey)!
  const timing = useCalculationTiming()
  let abort: (() => void) | undefined
  // The continuation retains the exact search origin, direction, selected ID
  // and remaining minutes. Retry only the missing minute of that search.
  let current: Request | null = null

  function request(operation: Request) {
    const { options, search, visit } = operation
    notice.value = ''
    failed.value = false
    searching.value = search
    progress.value = 0
    current = operation
    if (timing.phase.value === 'idle') timing.begin()
    else timing.progress()
    function failure(issue?: CalculationFailure) {
      if (current !== operation) return
      abort = undefined
      timing.end()
      searching.value = false
      if (solverLimit(issue)) {
        current = null
        notice.value =
          'A flight reached its calculation limit. Try a different sky model or breakup setting.'
        return
      }
      failed.value = true
      notice.value = search ? 'Search interrupted.' : 'Could not calculate sightings.'
    }
    abort = service.request(
      { kind: 'report', request: options },
      (result) => {
        if (current !== operation) return
        if (result.kind !== 'report' || result.report.startMs !== options.startMs) return failure()
        abort = undefined
        // Navigation may start the next minute or cancel this operation.
        // Retain the exact continuation if interpreting the report fails.
        try {
          visit(result.report)
        } catch {
          return failure()
        }
        if (current === operation) {
          current = null
          timing.end()
        }
      },
      failure,
      (fraction) => {
        if (current !== operation) return
        timing.progress()
        progress.value = Math.floor(fraction * 100)
      },
      () => {
        if (current !== operation) return
        progress.value = 0
        timing.begin()
      },
    )
  }
  function retry() {
    if (!current || (!failed.value && timing.phase.value !== 'stalled')) return
    const same = current
    const stalled = timing.phase.value === 'stalled'
    cancelRequest()
    if (stalled) service.restart()
    request({ ...same })
  }
  function cancelRequest() {
    current = null
    abort?.()
    abort = undefined
    timing.end()
  }
  function cancel() {
    cancelRequest()
    searching.value = false
    notice.value = ''
    progress.value = 0
    minute.value = 0
    failed.value = false
  }
  function cancelSearch() {
    if (current?.search || (notice.value && !failed.value)) cancel()
  }
  function refresh() {
    const options = input()
    cancel()
    report.value = null
    if (options && mode === 'live')
      request({
        options,
        search: false,
        visit(result) {
          report.value = result
        },
      })
  }
  // A manual search snapshots its starting minute in the click handler.
  // Flush that change before dispatch so it cannot cancel its own first request.
  watch([input, service.terrainRevision], refresh, {
    immediate: true,
    flush: mode === 'live' ? 'pre' : 'sync',
  })
  onBeforeUnmount(cancel)

  function find(direction: Search, time: number, epochMs: number, selectedId?: string) {
    const initial = report.value
    const options = input()
    if (!options || searching.value) return
    cancel()
    let remaining = SEARCH_MINUTES
    function visit(bin: SkyReport) {
      const match = neighbor(bin, direction, time, selectedId)
      if (match) {
        searching.value = false
        inspect(match, direction === 'sighting' ? match.referenceMs : match.bestMs)
        return
      }
      const startMs = neighborStart(bin.startMs, direction)
      if (startMs < epochMs || remaining <= 0) {
        searching.value = false
        const label = direction === 'sighting' ? 'reference sighting' : 'candidate'
        notice.value =
          startMs < epochMs
            ? 'Reached the start of the observation.'
            : `No ${label} within ${SEARCH_MINUTES} adjacent minutes.`
        return
      }
      remaining--
      minute.value = SEARCH_MINUTES - remaining
      request({ options: { ...options!, startMs }, search: true, visit })
    }
    if (initial) visit(initial)
    else request({ options, search: true, visit })
  }
  return {
    report,
    searching,
    notice,
    progress,
    minute,
    failed,
    phase: timing.phase,
    find,
    cancel,
    cancelSearch,
    retry,
  }
}
