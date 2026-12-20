import { onBeforeUnmount, ref } from 'vue'
import { resolveScenario } from '../scenarios'
import type { ActivationResult, Destination } from './scenarioActivation'
import type { Playback } from './playback'

interface ActivationHooks {
  available(): boolean
  confirm(destination: Destination, accept: () => void, decline: () => void): void
  dismiss(): void
  prepare(destination: Destination, signal: AbortSignal, complete: () => void): Promise<void>
  invalidate(): void
}

/** One owner from validation through first draw. Cancellation settles immediately
 * even if a browser image decode cannot be interrupted. */
export function useScenarioActivation(clock: Playback, hooks: ActivationHooks) {
  const activation = ref<'idle' | 'confirming' | 'preparing'>('idle')
  let interrupt: ((failure?: boolean) => void) | undefined

  async function activateScenario(input: unknown): Promise<ActivationResult> {
    if (interrupt || !hooks.available())
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Open a scenario from a ready observation.',
      }
    const destination = resolveScenario(input)
    if (!destination.ok) return { ok: false, reason: 'invalid', issues: destination.issues }

    return new Promise<ActivationResult>((resolve) => {
      const request = new AbortController()
      function finish(result: ActivationResult) {
        if (interrupt !== cancel) return
        interrupt = undefined
        const held = activation.value === 'preparing'
        if (!result.ok) request.abort()
        if (held) clock.release('scenario', performance.now())
        activation.value = 'idle'
        if (held) hooks.invalidate()
        resolve(result)
      }
      function cancel(failure = false) {
        // Closing the work-protection dialog synchronously invokes decline.
        // Settle our actual outcome first so it cannot mask graphics loss.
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
      interrupt = cancel
      activation.value = 'confirming'
      hooks.confirm(
        destination,
        () => {
          if (interrupt !== cancel) return
          clock.hold('scenario', performance.now())
          activation.value = 'preparing'
          void hooks
            .prepare(destination, request.signal, () =>
              finish({ ok: true, scenario: destination.scenario }),
            )
            .catch((error: unknown) =>
              finish({
                ok: false,
                reason: 'failed',
                message:
                  error instanceof Error ? error.message : 'The opening sky could not be prepared.',
              }),
            )
        },
        () => finish({ ok: false, reason: 'canceled', message: 'Scenario opening canceled.' }),
      )
    })
  }
  function cancelActivation() {
    interrupt?.()
  }
  onBeforeUnmount(cancelActivation)
  return {
    activation,
    activateScenario,
    cancelActivation,
    graphicsInterrupted: () => interrupt?.(true),
  }
}
