import { withMeteorControls } from '../simulation/arrivals/controls'
import { effectScope, shallowRef, watch } from 'vue'
import type { Investigation } from '../persistence/workspace'
import type { Scenario } from '../scenarios'
import { resolveMeteor } from '../scenarios/meteors'
import { createEntryLookup } from '../simulation/arrivals'
import { structuralSettings } from '../simulation/fragmentation/settings'
import { modelReason, resolveDefaults, showerRegistry } from '../simulation/showers'
import { componentSolution, type Model } from '../simulation/solutions'
import { createSolutionQueue, type PreparedFlight } from './useSolutions'
import { sameSettings } from './workProtection'

export type { PreparedFlight }

type Queue = ReturnType<typeof createSolutionQueue>

async function settle({ ui }: Queue, signal: AbortSignal) {
  if (ui.pending.value.length) {
    await new Promise<void>((resolve) => {
      const stop = watch(
        [ui.pending, ui.calculationPhase],
        ([pending, phase]) => {
          if (!pending.length || phase === 'stalled') {
            stop()
            resolve()
          }
        },
        { flush: 'sync' },
      )
    })
  }
  signal.throwIfAborted()
  if (ui.pending.value.length) throw new Error('The flight calculation stopped responding.')
}

/** Rebuild a validated investigation with the same worker protocol as an edit.
 * The active inspector and its queue are untouched until the caller commits. */
export async function prepareFlight(
  { sky, meteors }: Scenario,
  { flight }: Investigation,
  signal: AbortSignal,
): Promise<PreparedFlight> {
  signal.throwIfAborted()
  const def = meteors?.find((m) => m.id === flight.entry.id)
  const resolved = def && resolveMeteor(def, sky.epochUtcMs)
  if (resolved && !resolved.ok) throw Error('Invalid authored meteor.')
  const shower =
    resolved?.value.shower ??
    withMeteorControls(showerRegistry.get(sky.shower.id, sky.shower.version), sky.meteorControls)
  const entry = resolved?.value.incident ?? createEntryLookup(sky.seed, shower)(flight.entry)
  if (!entry || (!def && entry.massMg < sky.minimumMg))
    throw new Error('The meteor is missing from this sky.')
  const { profile, structure } = resolveDefaults(
    shower,
    entry.populationId,
    def?.profile ?? sky.profile,
    def ? 'intact' : sky.structure,
  )
  const breakup = modelReason(shower, 'thermal', entry.populationId)
    ? undefined
    : structuralSettings(entry, structure, profile)

  const scope = effectScope(true)
  const queue = scope.run(() => createSolutionQueue(shallowRef(shower)))!
  const { ui } = queue
  // Disposal retires the worker and empties the queue, releasing settle()
  // even for workers that never reply.
  signal.addEventListener('abort', queue.dispose, { once: true })
  try {
    ui.load(entry, def ? 'thermal' : sky.model, profile, breakup, flight)
    await settle(queue, signal)
    const failures = queue.failures.value

    // A cold restore has inputs but no cached trace. Rebuild the last good
    // Thermal preview while preserving the failed request for Retry or Revert.
    if (failures.thermal && ui.canRevertThermal.value) {
      ui.revertThermal()
      await settle(queue, signal)
    }
    const solutions = ui.solutions.value
    const has = (model: Model) => solutions.some((s) => s.model === model)
    // Trials use the Thermal solver revision, but a successful trial supplies
    // its own physical flight. Its unedited background preview can fail.
    const previewOnly =
      has('experiment') &&
      flight.model !== 'thermal' &&
      !flight.compare &&
      !flight.settings.camo &&
      !flight.settings.shell &&
      !flight.previous.thermal?.camo &&
      !flight.previous.thermal?.shell
    if (!previewOnly && flight.compatibility.thermal !== null && !has('thermal'))
      throw new Error(ui.errors.value.thermal ?? 'The Thermal flight is unavailable.')
    if (flight.compatibility.classical !== null && !has('classical'))
      throw new Error(ui.errors.value.classical ?? 'The Classical flight is unavailable.')
    if (flight.trial && !has('experiment')) {
      // A failed edit can reopen with its own error and previous inputs.
      // Losing a result that was already applied is a reconstruction failure.
      const requested = { experiment: flight.trial, breakup: flight.breakup }
      if (!failures.experiment || sameSettings(requested, flight.previous.trial))
        throw new Error(failures.experiment?.message ?? 'The experiment cannot be rebuilt.')
    }
    const active = ui.active.value
    if (ui.current.value !== flight.model || (!active && flight.model !== 'experiment'))
      throw new Error('The selected flight is unavailable.')
    if (flight.componentId && (!active || !componentSolution(active, flight.componentId)))
      throw new Error('The selected meteor component is unavailable.')
    return {
      entry,
      profile,
      skyBreakup: breakup ?? null,
      request: flight,
      active,
      solutions,
      failures,
      appliedThermal: ui.appliedThermal.value,
    }
  } finally {
    signal.removeEventListener('abort', queue.dispose)
    queue.dispose()
    scope.stop()
  }
}
