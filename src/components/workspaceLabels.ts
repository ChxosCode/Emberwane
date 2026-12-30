import type { LibrarySummary, WorkspaceSummary } from '../persistence'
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

export function showerName(id: string, seasonal = false) {
  if (seasonal) return 'Seasonal meteors'
  return showerRegistry.list.find((s) => s.id === id)?.name ?? id
}

// Use a fixed local wall time. The sky uses simulated UTC, and a relative
// autosave age would need updating while someone reads a long list.
let wallTime: Intl.DateTimeFormat | undefined
export function autosavedAt(work: Pick<WorkspaceSummary, 'modifiedAt'>, prefix = 'Autosaved') {
  wallTime ??= new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return prefix + ' ' + wallTime.format(work.modifiedAt) + ' local'
}

// Use a short, stable portion of the local identity, never a list position
// or revision. Two copies can be saved at the same instant.
export function savedIdentities(
  skies: readonly Pick<LibrarySummary, 'id' | 'name' | 'modifiedAt'>[],
) {
  const groups = new Map<string, (typeof skies)[number][]>()
  for (const item of skies) {
    const name = item.name.normalize().toLowerCase()
    const group = groups.get(name)
    if (group) group.push(item)
    else groups.set(name, [item])
  }
  const labels = new Map<string, string>()
  let stamp: Intl.DateTimeFormat | undefined
  for (const group of groups.values()) {
    if (group.length < 2) continue
    stamp ??= new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' })
    for (const sky of group) {
      let length = 6
      while (
        length < sky.id.length &&
        group.some((other) => other.id !== sky.id && other.id.startsWith(sky.id.slice(0, length)))
      )
        length++
      labels.set(
        sky.id,
        'Sky ' + sky.id.slice(0, length) + ' · Saved ' + stamp.format(sky.modifiedAt) + ' local',
      )
    }
  }
  return labels
}

export function resumeLabel(work: WorkspaceSummary, verbose = false) {
  return (
    (verbose ? 'Resume work · ' : 'Resume ') + workspaceLabel[work.kind] + ' · ' + skyName(work)
  )
}
