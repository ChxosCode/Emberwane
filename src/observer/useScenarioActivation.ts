import { onBeforeUnmount, ref } from 'vue'
import { resolveScenario } from '../scenarios'
import type { ActivationResult, Destination } from './scenarioActivation'
import type { Playback } from './playback'
import type { RestorableWorkspace } from './workspaceRestore'

type CheckReview = (signal: AbortSignal) => Promise<void>

interface ActivationHooks {
  beforeChange(): void
  available(): boolean
  confirm(
    destination: Destination,
    accept: () => void,
    decline: () => void,
    workspace: boolean,
  ): void
  dismiss(): void
  prepare(
    destination: Destination,
    signal: AbortSignal,
    complete: () => void,
    work?: RestorableWorkspace,
    review?: CheckReview,
  ): Promise<void>
  invalidate(): void
}

/** One owner from validation through first draw. Cancellation settles immediately
 * even if a browser image decode cannot be interrupted. */
export function useScenarioActivation(clock: Playback, hooks: ActivationHooks) {
  const activation = ref<'idle' | 'confirming' | 'preparing'>('idle')
  let interrupt: ((failure?: boolean) => void) | undefined

  function activate(
    input: unknown,
    privateWork: boolean,
    review?: CheckReview,
  ): Promise<ActivationResult> {
    if (interrupt || !hooks.available())
      return Promise.resolve({
        ok: false,
        reason: 'unavailable',
        message: 'Open a scenario from a ready observation.',
      })
    hooks.beforeChange()
    return new Promise<ActivationResult>((resolve) => {
      const request = new AbortController()
      function finish(result: ActivationResult) {
        if (interrupt !== cancel) return
        interrupt = undefined
        if (!result.ok) request.abort()
        clock.release('scenario', performance.now())
        activation.value = 'idle'
        hooks.invalidate()
        resolve(result)
      }
      function cancel(failure = false) {
        const dismiss = activation.value === 'confirming' && interrupt === cancel
        finish(
          failure
            ? {
                ok: false,
                reason: 'failed',
                message: 'Graphics were interrupted while opening the scenario.',
              }
            : { ok: false, reason: 'canceled', message: 'Scenario opening canceled.' },
        )
        if (dismiss) hooks.dismiss()
      }
      function failed(error: unknown) {
        finish({
          ok: false,
          reason: 'failed',
          message:
            error instanceof Error ? error.message : 'The opening sky could not be prepared.',
        })
      }
      function open(destination: Destination, work?: RestorableWorkspace) {
        if (interrupt !== cancel) return
        activation.value = 'confirming'
        hooks.confirm(
          destination,
          () => {
            if (interrupt !== cancel) return
            clock.hold('scenario', performance.now())
            activation.value = 'preparing'
            void hooks
              .prepare(
                destination,
                request.signal,
                () => finish({ ok: true, scenario: destination.scenario }),
                work,
                review,
              )
              .catch(failed)
          },
          () => cancel(),
          !!work,
        )
      }
      interrupt = cancel
      if (privateWork) {
        // Claim the same lock before the lazy reader loads. A canceled import
        // must never turn into a replacement prompt on a subsequent visit.
        clock.hold('scenario', performance.now())
        activation.value = 'preparing'
        void import('./workspaceRestore')
          .then(({ readWorkspace }) => {
            if (interrupt !== cancel) return
            const result = readWorkspace(input)
            if (!result.ok) return finish(result)
            open(result.destination, result)
          })
          .catch(failed)
      } else {
        const destination = resolveScenario(input)
        if (!destination.ok)
          return finish({ ok: false, reason: 'invalid', issues: destination.issues })
        open(destination)
      }
    })
  }
  function cancelActivation() {
    interrupt?.()
  }
  onBeforeUnmount(cancelActivation)
  return {
    activation,
    activateScenario: (input: unknown) => activate(input, false),
    restoreWorkspace: (input: unknown) => activate(input, true),
    restoreReviewedWorkspace: (input: unknown, review: CheckReview) =>
      activate(input, true, review),
    cancelActivation,
    graphicsInterrupted: () => interrupt?.(true),
  }
}
