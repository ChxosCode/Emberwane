import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import {
  neighbor,
  neighborStart,
  SEARCH_MINUTES,
  type Search,
  type SkyReport,
  type SkyRequest,
  type ReportSighting,
} from './skyReport'
import { MINUTE_MS } from './entries'
import type { ObservationReport } from './authoredReports'
import { skyServiceKey } from './skyService'
import { useCalculationTiming } from './calculationTiming'
import { solverLimit, type CalculationFailure } from './calculationFailure'
import { useFeedback } from './workProtection'

interface ReportNotice {
  kind: 'empty' | 'boundary' | 'limit' | 'interrupted'
  message: string
}

interface Request {
  readonly options: SkyRequest
  readonly search: boolean
  readonly visit: (report: ObservationReport) => void
}

export function useSkyReport(
  input: () => SkyRequest | null,
  inspect: (s: ReportSighting, t: number) => void,
  mode: 'live' | 'on-demand' = 'live',
) {
  const report = shallowRef<ObservationReport | null>(null)
  const searching = ref(false)
  const outcome = shallowRef<ReportNotice | null>(null)
  const { feedback, notify, clearFeedback } = useFeedback()
  const notice = computed(() => outcome.value?.message ?? feedback.value)
  const failed = computed(() => outcome.value?.kind === 'interrupted')
  const empty = computed(() => outcome.value?.kind === 'empty')
  const progress = ref(0)
  const minute = ref(0)
  const service = inject(skyServiceKey)!
  const timing = useCalculationTiming()
  let debounce: ReturnType<typeof setTimeout> | undefined
  let abort: (() => void) | undefined
  // The continuation retains the exact search origin, direction, selected ID
  // and remaining minutes. Retry only the missing minute of that search.
  let current: Request | null = null

  function request(operation: Request) {
    const { options, search, visit } = operation
    const composition = service.composition.value
    outcome.value = null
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
        outcome.value = {
          kind: 'limit',
          message:
            'A flight reached its calculation limit. Try a different sky model or breakup setting.',
        }
        return
      }
      outcome.value = {
        kind: 'interrupted',
        message: search ? 'Search interrupted.' : 'Could not calculate sightings.',
      }
    }
    abort = service.request(
      { kind: 'report', request: options },
      (result) => {
        if (current !== operation) return
        if (result.kind !== 'report' || result.report.startMs !== options.startMs) return failure()
        abort = undefined
        // The worker never receives an authored trajectory. Yield between
        // expensive assessments and publish only the complete minute. A
        // navigation callback can immediately start the next search bin.
        const generated = result.report
        const remaining = composition?.compose(options, generated)
        function finish() {
          if (current !== operation || service.composition.value !== composition) return
          abort = undefined
          try {
            let combined: ObservationReport = generated
            if (remaining) {
              const start = performance.now()
              let part = remaining.next()
              while (!part.done) {
                if (performance.now() - start >= 3) {
                  const timer = setTimeout(finish, 0)
                  abort = () => clearTimeout(timer)
                  return
                }
                part = remaining.next()
              }
              combined = part.value
            }
            visit(combined)
          } catch {
            return failure()
          }
          if (current === operation) {
            current = null
            timing.end()
          }
        }
        finish()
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
    clearTimeout(debounce)
    debounce = undefined
    current = null
    abort?.()
    abort = undefined
    timing.end()
  }
  function cancel() {
    cancelRequest()
    searching.value = false
    outcome.value = null
    clearFeedback()
    progress.value = 0
    minute.value = 0
  }
  function cancelByUser() {
    if (!searching.value) return
    cancel()
    notify('Search canceled.')
  }
  function cancelSearch() {
    // A seek can cancel an adjacent-minute search, but it cannot fix a
    // failed report for the same minute. Keep that cause until refresh.
    if (mode === 'live' && !report.value && !current?.search) return
    if (current?.search || notice.value) cancel()
  }
  function refresh() {
    const options = input()
    cancel()
    report.value = null
    if (options && mode === 'live') {
      const start = () =>
        request({
          options,
          search: false,
          visit(result) {
            report.value = result
          },
        })
      // Cancel immediately. Only delay the replacement minute while editing
      // a directional sky. Searches always use the current committed inputs.
      if (options.conditions.aurora || options.conditions.weather) {
        timing.begin()
        debounce = setTimeout(start, 150)
      } else start()
    }
  }
  // A manual search snapshots its starting minute in the click handler.
  // Flush that change before dispatch so it cannot cancel its own first request.
  watch([input, service.terrainRevision, service.composition], refresh, {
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
      // A scheduled event may have opened an interval before the configured
      // epoch. Search forward through it, and stop at the earlier floor only
      // when the entire preceding bin is inaccessible.
      const beforeStart =
        direction === 'previous' && startMs + MINUTE_MS <= (options!.earliestUtcMs ?? epochMs)
      if (beforeStart || remaining <= 0) {
        searching.value = false
        const label =
          direction === 'sighting'
            ? 'reference sighting'
            : direction === 'crossing'
              ? 'clear crossing'
              : 'candidate'
        outcome.value = beforeStart
          ? { kind: 'boundary', message: 'Reached the start of the observation.' }
          : { kind: 'empty', message: `No ${label} within ${SEARCH_MINUTES} adjacent minutes.` }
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
    empty,
    phase: timing.phase,
    find,
    cancel,
    cancelByUser,
    cancelSearch,
    retry,
  }
}
