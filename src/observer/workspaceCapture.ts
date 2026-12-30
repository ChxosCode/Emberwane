import { toRaw } from 'vue'
import type { EditorDraft, ObservationState, WorkingSnapshot } from '../persistence/workspace'
import type { MeteorRef } from '../persistence/workspaceReader'
import type { Scenario } from '../scenarios'
import type { Entry } from '../simulation/arrivals'
import type { CapturedInvestigation, FlightContext } from './flightCapture'
import type { ObservationCapture } from './scenarioCapture'

export type FlightEditor = Pick<FlightContext, 'folded' | 'metric' | 'graphRange'>

// Only the mounted components know which panels and graph window are visible.
export interface WorkspaceSurface {
  readonly guided?: boolean
  panels(): { skyExpanded: boolean; entriesExpanded: boolean; returnLocal: boolean }
  flightEditor(): FlightEditor | undefined
  mounted(): WorkingSnapshot['kind']
  preload?(kind: WorkingSnapshot['kind'], guided?: boolean): Promise<void>
  backupPanels?(): () => void
  restorePanels?(state: ObservationState['navigation']): void
  restoreEditor?(editor: FlightEditor): void
}
export interface WorkspaceInputs {
  readonly scenario: Scenario
  readonly observation: ObservationState
  readonly kind: WorkingSnapshot['kind']
  readonly previous: CapturedInvestigation | null
  readonly investigation: CapturedInvestigation | null
}

export type WorkspaceCapture =
  | { readonly ok: true; readonly snapshot: WorkingSnapshot }
  | Extract<ObservationCapture, { ok: false }>
  | {
      readonly ok: false
      readonly reason: 'invalid' | 'unavailable' | 'incompatible'
      readonly message: string
    }

export function meteorReference(entry: Entry | null | undefined): MeteorRef | null {
  if (!entry) return null
  const { id, utcMs, showerId, showerVersion, populationId } = entry
  return { id, utcMs, showerId, showerVersion, populationId }
}

// Flight's own drafts can be parked under a study. An open control for the
// same field is authoritative, e.g. observing conditions in Recovery.
export function studyDrafts(parked: readonly EditorDraft[], current: readonly EditorDraft[]) {
  return [
    ...parked.filter((p) => !current.some((d) => d.editor === p.editor && d.field === p.field)),
    ...current,
  ]
}

// Detach the selected input records before loading the validator. Every
// nested settings object must belong to the request before a lazy import yields.
function detach<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  const data = toRaw(value)
  if (Array.isArray(data)) return data.map(detach) as T
  return Object.fromEntries(Object.entries(data).map(([key, v]) => [key, detach(v)])) as T
}

export function retainInvestigation(input: CapturedInvestigation) {
  return detach(input)
}

export async function captureInputs(source: WorkspaceInputs): Promise<WorkspaceCapture> {
  try {
    const inputs = detach(source)
    const { finishCapture } = await import('../persistence/workspace')
    const result = finishCapture(inputs)
    if (result.ok) return { ok: true, snapshot: result.value }
    return {
      ok: false,
      reason: result.reason === 'incompatible' ? 'incompatible' : 'invalid',
      message: result.message,
    }
  } catch {
    return {
      ok: false,
      reason: 'unavailable',
      message: 'Could not prepare workspace capture. Retry when the workspace is available.',
    }
  }
}
