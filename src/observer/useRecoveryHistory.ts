import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import type { Horizontal } from '../astronomy/frames'
import type { FlightObserver } from '../simulation/flights/observer'
import type { FlashSettings } from '../simulation/illumination'
import { perceptionSteps } from '../simulation/perception/history'
import type { PerceptionHistory, PerceptionSettings } from '../simulation/perception'
import type { FlightSolution } from '../simulation/solutions'
import type { Environment } from '../simulation/visibility/environment'
import { sameSettings } from './workProtection'
import type { recoveryChartSteps, recoveryChart } from './recoveryPlot'

interface Source {
  readonly solution: FlightSolution
  readonly observer: FlightObserver
  readonly environment: Environment
  readonly flash: FlashSettings
  readonly blocked: (d: Horizontal) => boolean
}

interface Result {
  readonly source: Source
  readonly settings: PerceptionSettings
  readonly history: PerceptionHistory
  readonly plot: MarginPlot | null
  readonly margin: ReturnType<typeof recoveryChart> | null
}
type MarginPlot = (
  history: PerceptionHistory,
  settings: PerceptionSettings,
) => ReturnType<typeof recoveryChartSteps>

const sliceMs = 8
const delayMs = 120

/** One applied settings/history pair. A new physical context or a change of
 * observer invalidates it. Edits within that context can retain it for comparison. */
export function useRecoveryHistory(
  source: Readonly<Ref<Source | null>>,
  requested: Readonly<Ref<PerceptionSettings>>,
  plot: Readonly<Ref<MarginPlot | null>>,
  configure: (settings: PerceptionSettings) => PerceptionSettings,
  hold?: (held: boolean) => void,
) {
  const result = shallowRef<Result | null>(null)
  const updating = ref(false)
  const failed = ref(false)
  const revision = ref(0)
  const expensive = new WeakSet<FlightSolution>()
  let historyTask: ReturnType<typeof perceptionSteps> | undefined
  let prepared: PerceptionHistory | undefined
  let dragging = false
  let flushDelay: (() => void) | undefined
  let held = false
  function keepTime(active: boolean) {
    if (held === active) return
    held = active
    hold?.(active)
  }

  watch(
    [source, requested, revision, plot],
    ([input, next, attempt, chart], previous, cleanup) => {
      const slider = dragging
      dragging = false
      failed.value = false
      if (input !== previous[0]) result.value = null
      // A target or timeline change can reuse even a partially compiled
      // history. Discard it whenever physical or observer inputs change.
      if (input !== previous[0] || next !== previous[1] || attempt !== previous[2]) {
        historyTask = undefined
        prepared = sameSettings(next, result.value?.settings) ? result.value?.history : undefined
      }
      if (
        !input ||
        (result.value && prepared === result.value.history && result.value.plot === chart)
      ) {
        updating.value = false
        keepTime(false)
        return
      }

      const context = input
      const { solution, observer, environment, flash, blocked } = context
      const configured = configure(next)
      function* prepare(): Generator<void, Result> {
        if (!prepared) {
          historyTask ??= perceptionSteps(
            solution,
            observer,
            environment,
            flash,
            configured,
            blocked,
          )
          prepared = yield* historyTask
          historyTask = undefined
        }
        const margin = chart ? yield* chart(prepared, configured) : null
        return { source: context, settings: next, history: prepared, margin, plot: chart }
      }
      const task = prepare()
      let timer: ReturnType<typeof setTimeout>
      cleanup(() => {
        clearTimeout(timer)
        flushDelay = undefined
      })

      function resume() {
        // Standalone scientific callers without a playback clock are synchronous.
        const deadline = hold ? performance.now() + sliceMs : Infinity
        try {
          do {
            const step = task.next()
            if (step.done) {
              result.value = step.value
              updating.value = false
              keepTime(false)
              return
            }
          } while (!hold || performance.now() < deadline)
        } catch {
          updating.value = false
          failed.value = true
          keepTime(true)
          return
        }
        expensive.add(solution)
        updating.value = true
        keepTime(true)
        timer = setTimeout(resume, 0)
      }
      if (slider && expensive.has(solution)) {
        updating.value = true
        keepTime(true)
        timer = setTimeout(() => {
          flushDelay = undefined
          resume()
        }, delayMs)
        flushDelay = () => {
          clearTimeout(timer)
          flushDelay = undefined
          resume()
        }
      } else resume()
    },
    { immediate: true, flush: hold ? 'pre' : 'sync' },
  )

  if (hold) onScopeDispose(() => keepTime(false))
  return {
    updating,
    failed,
    // An edit can arrive before the queued watcher runs. Check the source
    // itself so a slot or flight change never inherits unrelated readings.
    previousObserver() {
      const completed = result.value
      return completed &&
        completed.source === source.value &&
        !sameSettings(completed.settings, requested.value)
        ? completed.settings
        : null
    },
    history: computed(() => result.value?.history ?? null),
    margin: computed(() => (result.value?.plot === plot.value ? result.value.margin : null)),
    settings: computed(() => result.value?.settings ?? requested.value),
    retry: () => revision.value++,
    markDrag() {
      dragging = true
    },
    flush() {
      // The change event can arrive before Vue's queued watcher for input.
      if (!dragging) flushDelay?.()
      dragging = false
    },
  }
}
