import type { Component } from 'vue'
import type {
  LibraryListing,
  LibrarySummary,
  LocalScenario,
  WorkspaceSummary,
  WorkspaceListing,
  WorkingSnapshot,
} from '../persistence'
import type { Scenario } from '../scenarios'

export type LibraryEdit = 'rename' | 'duplicate' | 'delete'
export type LibraryAction = 'list' | 'create' | 'update' | 'copy'
export type LibraryPage =
  | LibraryAction
  | LibraryEdit
  | 'guard'
  | 'discardWork'
  | 'conflictWork'
  | 'replaceWork'
  | 'resumeWork'

export interface ScenarioLibraryController {
  host: 'explore' | 'standalone' | null
  page: LibraryPage
  active: LocalScenario | null
  dirty: boolean
  count: number | null
  items: LibraryListing['items']
  problems: LibraryListing['problems']
  selected: LibrarySummary | null
  name: string
  currentView: boolean
  opening: Scenario | null
  recent: boolean
  inspecting: boolean
  demo: boolean
  error: string
  conflict: boolean
  canReload: boolean
  busy: boolean
  preparing: boolean
  notice: string
  warning: string
  hasCheckpoint: boolean
  workspaces: readonly WorkspaceSummary[]
  workspaceProblems: WorkspaceListing['problems']
  recentWork: WorkspaceSummary | null
  selectedWork: WorkspaceSummary | null
  checkpointStatus: string
  checkpointIssue: string
  checkpointRetryable: boolean
  workBusy: boolean
  workError: string
  progressText: string
  updateName: string
  diverged: boolean
  canResolve: boolean
  currentKind: WorkingSnapshot['kind']
  isCurrent(item: WorkspaceSummary): boolean
  isParked(item: WorkspaceSummary): boolean
  resume(item: WorkspaceSummary): void
  reviewDiscard(item: WorkspaceSummary): void
  reviewConflict(): void
  reviewReplace(): void
  clearWork(): void
  replaceWork(): void
  retryWork(): void
  component: Component | null
  closeSignal: number
  begin(action: LibraryAction): void
  edit(action: LibraryEdit, item: LibrarySummary): void
  open(item: LibrarySummary): void
  submit(): void
  back(): void
  close(): void
  retry(): void
  saveInstead(): void
  discard(): void
  conflictCopy(): void
  reload(): void
}
