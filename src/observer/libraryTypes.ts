import type { Component } from 'vue'
import type {
  LibraryListing,
  LibrarySummary,
  LocalScenario,
  WorkspaceSummary,
  WorkspaceListing,
  WorkingSnapshot,
  UnavailableReview,
} from '../persistence'
import type { Scenario, ScenarioOpening } from '../scenarios'
import type { WorkAction } from './workspaceFeedback'
import type { ScenarioFile } from '../scenarios/file'

export type LibraryEdit = 'rename' | 'duplicate' | 'delete'
export type LibraryAction = 'list' | 'create' | 'update' | 'copy'
export interface VisitDecision {
  readonly title: string
  readonly warning: string
  readonly discard: string
  readonly save: string
  readonly afterSave: string
}
export type LibraryPage =
  | LibraryAction
  | LibraryEdit
  | 'importFile'
  | 'exportFile'
  | 'guard'
  | 'discardWork'
  | 'conflictWork'
  | 'replaceWork'
  | 'resumeWork'
  | 'unavailableWork'
  | 'discardUnavailable'

export interface ScenarioLibraryController {
  readonly guided: boolean
  readonly photos: ReturnType<typeof import('./savedPhotos').savedPhotos>
  readonly original: LocalScenario | null
  readonly temporary: boolean
  readPreview(item: LibrarySummary): Promise<LocalScenario>
  saveSnapshot(opening: ScenarioOpening, action: 'new' | 'replace', peakUtcMs?: number): void
  host: 'explore' | 'standalone' | null
  page: LibraryPage
  active: LocalScenario | null
  readonly importedTitle: string | null
  filePreview: ScenarioFile | null
  fileTitle: string
  fileChanged: boolean
  workingOpeningUtcMs: number | null
  shareSaved(onCancel?: () => void): void
  readonly replacingOpening: boolean
  keepWorkingOpening: boolean
  reviewImport(file: Blob): void
  reviewExport(item: LibrarySummary): void
  refreshState(): void
  downloadFile(draft?: ReturnType<typeof import('./sharedScenario').sharingDraft>): void
  openFile(): void
  dirty: boolean
  count: number | null
  items: LibraryListing['items']
  problems: LibraryListing['problems']
  selected: LibrarySummary | null
  name: string
  upgradeAtmosphere: boolean
  readonly canUpgradeAtmosphere: boolean
  upgradeEclipses: boolean
  readonly canUpgradeEclipses: boolean
  readonly upgrading: boolean
  currentView: boolean
  canUseCurrentView: boolean
  opening: Scenario | null
  recent: boolean
  inspecting: boolean
  readonly inspectionSaveNote: string
  demo: boolean
  error: string
  conflict: boolean
  canReload: boolean
  busy: boolean
  preparing: boolean
  notice: string
  warning: string
  visitDecision: VisitDecision | null
  hasCheckpoint: boolean
  workspaces: readonly WorkspaceSummary[]
  workspaceProblems: WorkspaceListing['problems']
  recentWork: WorkspaceSummary | null
  selectedWork: WorkspaceSummary | null
  checkpointStatus: string
  checkpointIssue: string
  checkpointAction: WorkAction
  canSave: boolean
  storageError: string
  retryLabel: string
  unavailable: UnavailableReview | null
  canPreserveLive: boolean
  reviewUnavailable(owner: string | null): void
  confirmUnavailable(): void
  discardUnavailable(): void
  keepWork(): void
  checkWork(): void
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
  retryWork(): Promise<void>
  component: Component | null
  closeSignal: number
  begin(action: LibraryAction, accepted?: () => void): void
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
