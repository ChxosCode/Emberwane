import type { WorkspaceSummary } from '../persistence'
import { showerRegistry } from '../simulation/showers'

export const workspaceLabel = {
  observation: 'Observation',
  flight: 'Flight',
  train: 'Train',
  recovery: 'Recovery',
} as const

export function skyName(work: WorkspaceSummary) {
  return work.name ?? 'Unnamed sky'
}

export function showerName(id: string) {
  return showerRegistry.list.find((s) => s.id === id)?.name ?? id
}

// Use a fixed local wall time. The sky uses simulated UTC, and a relative
// autosave age would need updating while someone reads a long list.
let wallTime: Intl.DateTimeFormat | undefined
export function autosavedAt(work: Pick<WorkspaceSummary, 'modifiedAt'>) {
  wallTime ??= new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return 'Autosaved ' + wallTime.format(work.modifiedAt) + ' local'
}

export function resumeLabel(work: WorkspaceSummary, verbose = false) {
  return (
    (verbose ? 'Resume work · ' : 'Resume ') + workspaceLabel[work.kind] + ' · ' + skyName(work)
  )
}
