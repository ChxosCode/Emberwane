import { computed, onBeforeUnmount, shallowReactive, shallowRef, watch } from 'vue'
import { previousSessionOwner } from './previousSession'
import { savedPhotos } from './savedPhotos'
import { landscapes } from '../landscapes/registry'
import type {
  Failure,
  Library,
  LibrarySummary,
  LocalScenario,
  Result,
  WorkspaceSummary,
} from '../persistence'
import { resolveTime, type Scenario } from '../scenarios'
import { showerRegistry } from '../simulation/showers'
import { changedSky, type SkyLink } from './scenarioLinks'
import { placeForSite } from '../exploration/places'
import { sameSettings } from './workProtection'
import type {
  LibraryAction,
  LibraryEdit,
  ScenarioLibraryController,
  VisitDecision,
} from './libraryTypes'
import type { AutomaticCheckpoints } from './automaticCheckpoints'
import { resumeWorkspace, type ResumeResult } from './resumeWorkspace'
import { statusText, workspaceDirectory } from './workspaceDirectory'
import { storageMessage, versionProblem, workAdvice } from './workspaceFeedback'
import type { useObserver } from './useObserver'

export type { ScenarioLibraryController } from './libraryTypes'

type Observer = Pick<
  ReturnType<typeof useObserver>,
  | 'links'
  | 'experimentNeedsConfirmation'
  | 'hasObservationDrafts'
  | 'hasInvestigationDrafts'
  | 'visitOrigin'
  | 'underlyingSky'
  | 'scenarioOpening'
  | 'captureScenario'
  | 'activateScenario'
  | 'openingProgress'
  | 'restoreReviewedWorkspace'
  | 'cancelActivation'
  | 'holdLibrary'
  | 'inspection'
  | 'lastViewed'
  | 'snapshot'
>

type Source = { link: SkyLink; sky: Scenario }
type VisitChange = { current?: string | undefined; next?: string }
type Guard = {
  sources: (Source & { drafts: boolean })[]
  proceed: () => void
  file: boolean
  applying: boolean
  draftIssue?: boolean
}
type Panel = typeof import('../components/ScenarioLibrary.vue')

function visitPlace(scenario: Scenario) {
  return (scenario.sky.exploration ?? placeForSite(scenario.sky.site)).name
}

function visitDecision(
  { current, next }: VisitChange,
  visit: Source,
  original: string,
): VisitDecision {
  const place = visitPlace(visit.sky)
  const record = visit.link.record?.name
  const subject = current ?? 'this visit'
  const changes = record ? '“' + record + '”' : next ? subject : 'this visit'
  const loss = 'Leaving without saving discards your changes to ' + changes + ' in ' + place + '. '
  if (next)
    return {
      title: 'Switch to ' + next + '?',
      warning: loss + 'You can still return to ' + original + '.',
      discard: 'Switch without saving',
      save: 'Save visit and switch',
      afterSave:
        'After saving, you’ll switch to ' + next + '. You can still return to ' + original + '.',
    }
  return {
    title: 'Leave ' + subject + '?',
    warning: loss + 'You’ll return to ' + original + ' with your previous view intact.',
    discard: 'Leave without saving',
    save: 'Save visit and return',
    afterSave: 'After saving, you’ll return to ' + original + '.',
  }
}

function title({ sky, presentation }: Scenario) {
  if (sky.exploration) return sky.exploration.name + ' · ' + landscapes[sky.landscapeId].name
  const name =
    presentation.entries || presentation.flights
      ? showerRegistry.get(sky.shower.id, sky.shower.version).name
      : 'Night sky'
  return name + ' over ' + landscapes[sky.landscapeId].name
}

/** Route explicit user actions. Nothing opens the database or watches the
 * frame clock at startup. The observer remains the only live copy of the sky. */
export function useScenarioLibrary(
  observer: Observer,
  notify: (message: string) => void,
  checkpoints?: AutomaticCheckpoints,
  protectDrafts: (commit: (settingsCovered: boolean) => void) => void = (commit) => commit(false),
  guided = false,
) {
  const { links } = observer
  const directory = workspaceDirectory(links, checkpoints)
  const advice = computed(() => workAdvice(checkpoints?.status.value))
  const demo = computed(() => !observer.snapshot.value)
  let panel: Panel | undefined
  let repository: Library | undefined
  const photos = savedPhotos((id) => repository!.read(id))
  const currentOwner = () =>
    checkpoints?.owner?.(links.current.value) ?? links.current.value.record?.id ?? null
  let guard: Guard | undefined
  let source: Source | undefined
  // Reviewing from Save underlying sky must not throw away a typed name or
  // capture the guide's camera again when the visitor chooses Keep work.
  let editorReturn: { page: 'create' | 'copy' | 'update'; source: Source } | undefined
  let exportReturn: (() => void) | undefined
  let now: Scenario | null = null
  let workspaceRevision: string | null = null
  let fromList = false
  let listError = ''
  let listRetry = 'Retry'
  const storageError = shallowRef('')
  let sequence = 0
  let retry: () => void = () => {}
  let writing = false

  function copySource() {
    if (ui.page === 'duplicate') return ui.selected
    if (ui.page === 'copy' && !guard) return source?.link.record?.scenario.sky
    return null
  }

  const ui: ScenarioLibraryController = shallowReactive<ScenarioLibraryController>({
    get guided() {
      return guided && (!observer.inspection.inspecting || !!observer.inspection.replayOnly)
    },
    photos,

    get temporary() {
      return !!source?.link.temporary
    },
    get original() {
      return source?.link.record ?? null
    },
    async readPreview(item) {
      if (!repository) throw new Error('Reopen the library to preview this observation.')
      const result = await repository.read(item.id)
      if (!result.ok)
        throw new Error(
          result.reason === 'missing'
            ? 'This observation was removed. Return to Library and refresh.'
            : result.message,
        )
      if (result.value.revision !== item.revision)
        throw new Error('This observation changed in another tab. Return to Library and refresh.')
      return result.value
    },
    saveSnapshot(opening, action, peakUtcMs) {
      if (
        !source ||
        !ui.guided ||
        ui.busy ||
        !ui.name.trim() ||
        !['create', 'update', 'copy'].includes(ui.page)
      )
        return
      if (action === 'replace' && (ui.page !== 'update' || !source.link.record || ui.conflict))
        return
      const target = source
      const name =
        action === 'new' && ui.page === 'update' && ui.name.trim() === target.link.record?.name
          ? panel!.suggestCopyName(
              ui.name.trim(),
              ui.items.map((row) => row.name),
            )
          : ui.name.trim()
      const submitSnapshot = () => {
        if (!ui.host || source !== target || ui.busy) return
        void run(() =>
          save(target, {
            sky: { ...target.sky, opening },
            update: action === 'replace',
            name,
            peakUtcMs,
          }),
        )
      }
      if (guard) submitSnapshot()
      else protectDrafts(submitSnapshot)
    },
    host: null,
    page: 'list',
    filePreview: null,
    fileTitle: '',
    fileChanged: false,
    workingOpeningUtcMs: null,
    get importedTitle() {
      return links.current.value.importedTitle
    },
    reviewImport,
    reviewExport,
    refreshState: sync,
    shareSaved(onCancel) {
      if (ui.busy || ui.host || !ui.active || ui.inspecting) return
      exportReturn = onCancel
      present('standalone')
      ui.page = 'exportFile'
      loadExport(ui.active)
    },
    keepWorkingOpening: false,
    get replacingOpening(): boolean {
      return (
        (ui.guided && ui.page === 'update') ||
        !!source?.link.openingEdited ||
        (this.diverged && this.keepWorkingOpening)
      )
    },
    downloadFile,
    openFile,
    component: null,
    closeSignal: 0,
    count: null,
    items: [],
    problems: [],
    selected: null,
    name: '',
    upgradeAtmosphere: false,
    upgradeEclipses: false,
    get canUpgradeAtmosphere(): boolean {
      const sky = copySource()
      return !!sky && !sky.atmosphere
    },
    get canUpgradeEclipses(): boolean {
      const sky = copySource()
      return !!sky && !sky.lunarEclipses
    },
    get upgrading(): boolean {
      return (
        (this.upgradeAtmosphere && this.canUpgradeAtmosphere) ||
        (this.upgradeEclipses && this.canUpgradeEclipses)
      )
    },
    currentView: false,
    canUseCurrentView: false,
    error: '',
    warning: '',
    visitDecision: null,
    notice: '',
    busy: false,
    preparing: false,
    dirty: false,
    hasCheckpoint: false,
    selectedWork: null,
    unavailable: null,
    retryLabel: 'Retry',
    get canSave() {
      return (
        !(this.page === 'guard' && guard?.draftIssue) && !storageError.value && advice.value.canSave
      )
    },
    get canPreserveLive() {
      return (
        !!this.unavailable &&
        this.unavailable.owner === currentOwner() &&
        !this.demo &&
        this.canSave &&
        !!checkpoints?.unprotected(links.current.value, true)
      )
    },
    reviewUnavailable,
    confirmUnavailable,
    discardUnavailable: () => finishWork(discardUnavailable),
    keepWork,
    checkWork() {
      if (ui.canResolve) return reviewConflict()
      const action = ui.checkpointAction
      if (action === 'Review work') return reviewUnavailable(currentOwner())
      if (action === 'Save a copy') return begin(ui.active ? 'copy' : 'create')
      if (action) ui.retryWork()
    },
    get workspaces() {
      return directory.listing.value.items
    },
    get workspaceProblems() {
      return directory.listing.value.problems
    },
    get recentWork() {
      return (
        (guided
          ? this.workspaces.find((w: WorkspaceSummary) => w.owner === previousSessionOwner)
          : this.workspaces[0]) ?? null
      )
    },
    get workBusy() {
      return directory.busy.value
    },
    get workError() {
      return directory.error.value
    },
    get checkpointStatus() {
      return statusText(checkpoints?.status.value)
    },
    get storageError() {
      return storageError.value
    },
    get checkpointIssue() {
      return advice.value.message
    },
    get checkpointAction() {
      return advice.value.action
    },
    get canResolve() {
      return checkpoints?.status.value.phase === 'conflict'
    },
    get updateName() {
      return (source?.link ?? links.current.value).record?.name ?? ''
    },
    get diverged() {
      return (guard?.sources[0]?.link ?? links.current.value).diverged
    },
    get currentKind() {
      const ui = observer.inspection
      return ui.recoveryMode
        ? 'recovery'
        : ui.trainMode
          ? 'train'
          : ui.inspecting
            ? 'flight'
            : 'observation'
    },
    get progressText() {
      if (this.preparing && observer.openingProgress.value) return observer.openingProgress.value
      if (this.page === 'importFile' && !this.preparing) return 'Checking observation file…'
      if (this.page === 'exportFile') return 'Reading the saved sky…'
      const work = this.selectedWork
      if (
        this.page === 'discardWork' ||
        this.page === 'replaceWork' ||
        this.page === 'conflictWork'
      )
        return 'Checking your work…'
      if (this.page !== 'resumeWork' || !work) return 'Preparing the opening sky…'
      return work.kind === 'recovery'
        ? 'Rebuilding the Recovery study…'
        : work.kind === 'train'
          ? 'Rebuilding the persistent train…'
          : work.kind === 'flight'
            ? 'Rebuilding the meteor flight…'
            : 'Restoring the observation…'
    },
    isCurrent: (item) => !!checkpoints?.owns(item),
    isParked: directory.isParked,
    resume: (item) => protectDrafts(() => resume(item)),
    reviewDiscard,
    reviewConflict,
    reviewReplace() {
      if (!ui.busy && ui.canResolve && ui.selectedWork && !ui.error) ui.page = 'replaceWork'
    },
    clearWork: () => finishWork(() => changeWork('discardWork')),
    replaceWork: () => finishWork(() => changeWork('replaceWork')),
    async retryWork() {
      if (checkpoints && ui.checkpointAction.startsWith('Retry') && (await checkpoints.retry()))
        storageError.value = ''
    },
    conflict: false,
    get canReload() {
      return !observer.inspection.inspecting && !guard && !links.origin()
    },
    recent: false,
    get active() {
      return links.current.value.record
    },
    get demo() {
      return demo.value
    },
    get inspecting() {
      return observer.inspection.inspecting
    },
    get inspectionSaveNote() {
      const flight = observer.inspection
      if (flight.appliedMatch)
        return 'Save includes the applied meteor. Study settings stay private.'
      if (flight.applied)
        return 'Save keeps the applied version. Use Update meteor in Experiment first to include changes.'
      if (flight.trial)
        return 'Save includes the sky only. Use Apply to sky in Experiment first to include this trial.'
      return 'Save includes the sky only. Studies stay private.'
    },
    get opening() {
      if (this.page === 'update' && source?.link.record && !this.replacingOpening) {
        return { ...source.sky, opening: source.link.record.scenario.opening }
      }
      return this.currentView ? now : (source?.sky ?? null)
    },
    begin(action, accepted) {
      if (ui.busy) return
      // Legacy updates can write immediately. Guided updates always go through review.
      const start = () => {
        accepted?.()
        begin(action)
      }
      if (!ui.guided && action === 'update' && !guard && !ui.inspecting && !ui.diverged)
        protectDrafts(start)
      else start()
    },
    edit,
    open,
    submit: () => {
      // A successful save returns to the sky. Only applied settings are
      // written, so a parked opening or placement would otherwise be lost.
      if (source && !guard) protectDrafts(submit)
      else submit()
    },
    back,
    close,
    saveInstead,
    discard: proceed,
    retry: () => retry(),
    conflictCopy: () => begin('copy'),
    reload: () => {
      const active = ui.active
      if (!active || !ui.canReload) return
      // Reload already covers the stale sky. Protect separate drafts or
      // failed writes before handing off to the observer.
      protectDrafts((settingsCovered) => {
        const reload = () => openId(active.id, true)
        if (
          observer.hasObservationDrafts(settingsCovered) ||
          checkpoints?.unprotected(links.current.value, settingsCovered ? 'applied' : true)
        )
          protectSky(reload, 'replace', settingsCovered)
        else reload()
      })
    },
  })

  function sync() {
    const result = observer.captureScenario()
    ui.dirty = result.ok && changedSky(links.current.value, result.scenario)
    return result
  }

  function bind(link: SkyLink, record: LocalScenario) {
    link.record = record
    link.importedTitle = null
    link.custom = false
    link.diverged = false
    link.openingEdited = false
    if (link === links.current.value) {
      observer.scenarioOpening.value = record.scenario.opening
      sync()
    }
  }

  function detach(id: string, deletedHere = false) {
    // An external deletion removed the stored destination, not the visitor's
    // unfinished trial. Keep that trial available for an independent save.
    if (!deletedHere && repository && checkpoints) {
      for (const link of [links.current.value, links.origin()?.link])
        if (link?.record?.id === id) checkpoints.orphan(link, repository)
    }
    if (ui.active?.id === id && !links.current.value.openingEdited)
      observer.scenarioOpening.value = null
    links.forget(id)
    sync()
  }

  function failure(error: Failure, id?: string) {
    const reason = error.reason
    if (
      reason === 'quota' ||
      reason === 'blocked' ||
      reason === 'unavailable' ||
      reason === 'interrupted'
    ) {
      ui.error = storageMessage(reason)
    } else if (versionProblem(reason)) {
      ui.error =
        reason === 'incompatible'
          ? 'This saved item requires another version of Emberwane.'
          : 'The saved item or current settings could not be verified. Your sky is still here.'
      ui.retryLabel = ''
    } else ui.error = error.message
    if (error.reason === 'missing' && id) {
      detach(id)
      ui.error = 'This observation was removed in another tab. Your sky is still here.'
      if (ui.page === 'update') {
        ui.page = 'create'
        if (source) ui.name = title(source.sky)
        retry = submit
      }
    }
    if (error.reason === 'conflict' && id) {
      if (ui.page === 'update') ui.conflict = true
      else {
        ui.error = 'The saved record changed in another tab. Retry to refresh the library.'
        retry = () => begin('list')
      }
    }
    if (error.reason === 'unavailable') {
      storageError.value = ui.error
      repository?.close()
      repository = undefined
    }
  }

  function reset() {
    ui.error = ui.notice = ''
    if (!guard) {
      ui.warning = ''
      ui.visitDecision = null
    }
    ui.retryLabel = 'Retry'
    ui.conflict = false
  }

  // A canceled loader cannot install a view, present a stale sky or claim
  // the next dialog. Writes settle before their owning surface can close.
  async function run(action: () => Promise<void>, needsStorage = true) {
    if (ui.busy) return
    reset()
    const request = ++sequence
    retry = () => void run(action, needsStorage)
    ui.busy = true
    try {
      const module = panel ?? (await import('../components/ScenarioLibrary.vue'))
      if (sequence !== request) return
      panel = module
      ui.component = module.default
      if (needsStorage && !repository) {
        const result = await module.openLibrary()
        if (sequence !== request) {
          if (result.ok) result.value.close()
          return
        }
        if (!result.ok) {
          ui.error = storageError.value = storageMessage(result.reason)
          if (versionProblem(result.reason)) ui.retryLabel = ''
          return
        }
        storageError.value = ''
        repository = result.value
        links.onRelease(repository.releaseCheckpoint)
      }
      await action()
    } catch {
      if (request === sequence)
        ui.error = panel
          ? 'The library operation could not finish. Your sky is still here.'
          : 'The observation library could not load. Retry or return to your sky.'
    } finally {
      if (request === sequence) ui.busy = writing = ui.preparing = false
    }
  }

  async function refresh() {
    const request = sequence
    const result = await repository!.list()
    if (request !== sequence) return false
    if (!result.ok) {
      failure(result)
      return false
    }
    const { items, problems } = result.value
    await directory.load(repository!)
    if (request !== sequence) return false
    ui.items = items
    ui.problems = problems
    ui.count = items.length
    for (const link of [links.current.value, links.origin()?.link]) {
      const id = link?.record?.id
      if (id && !items.some((row) => row.id === id) && !problems.some((row) => row.id === id)) {
        detach(id)
        ui.notice = 'A linked observation was removed in another tab. Your sky is still here.'
      }
    }
    return true
  }

  function present(host: 'standalone' | 'explore') {
    if (host === 'standalone' && !ui.host) observer.holdLibrary(true)
    ui.host = host
  }

  // The same list can live under Explore or in its own native dialog.
  // A dismissed controller retains its last page but no longer owns a list.
  function browsingList() {
    return !!ui.host && ui.page === 'list'
  }

  function clearFile() {
    ui.filePreview = null
    exportReturn = undefined
    ui.fileTitle = ''
    ui.fileChanged = false
    ui.workingOpeningUtcMs = null
    listError = ''
    listRetry = 'Retry'
  }

  function dismiss(closeExplore = false) {
    ui.unavailable = null
    editorReturn = undefined
    clearFile()
    sequence++
    if (ui.host === 'standalone') observer.holdLibrary(false)
    else if (closeExplore && ui.host === 'explore') ui.closeSignal++
    ui.host = null
    ui.busy = ui.preparing = writing = false
    guard = source = undefined
    retry = () => {}
    ui.selected = null
    ui.selectedWork = null
    now = null
    fromList = false
    reset()
  }

  function back(downloaded = false) {
    if (ui.preparing) return observer.cancelActivation()
    if (writing) return
    // Cancelling Share from Scenario is an internal navigation. A completed
    // download, the HUD shortcut and the library list keep their own exits.
    if (!downloaded && ui.page === 'exportFile' && exportReturn && !fromList) {
      const resume = exportReturn
      dismiss()
      resume()
      return
    }
    if (ui.page === 'discardUnavailable') {
      ui.page = 'unavailableWork'
      return
    }
    ui.unavailable = null
    if (editorReturn) {
      sequence++
      ui.busy = false
      ui.page = editorReturn.page
      ui.selectedWork = null
      source = editorReturn.source
      editorReturn = undefined
      reset()
      return
    }
    if (fromList && ui.page !== 'list') {
      sequence++
      const review = guard?.file
      guard = source = undefined
      ui.busy = false
      ui.page = review ? 'importFile' : 'list'
      ui.selectedWork = null
      reset()
      if (!review) {
        ui.error = listError
        ui.retryLabel = listRetry
        retry = () => begin('list')
        clearFile()
      }
      return
    }
    // Cancelling a nested replacement prompt returns to the previous
    // editor. Only a standalone final exit ends the workspace visit.
    if (ui.host === 'standalone' && !guard) return protectDrafts(() => dismiss())
    dismiss()
    if (exploring) void directory.load(repository)
  }

  function close() {
    if (ui.preparing) return observer.cancelActivation()
    if (!writing) dismiss(true)
  }

  function capture() {
    const current = sync()
    if (!current.ok) {
      ui.error = current.message
      return
    }
    return { link: links.current.value, sky: current.scenario }
  }

  function begin(action: LibraryAction) {
    if (ui.busy) return
    if (
      editorReturn &&
      (ui.page === 'unavailableWork' || ui.page === 'conflictWork') &&
      editorReturn.page !== 'update'
    )
      return back()
    editorReturn = undefined
    // A file has an opening but no record to update. All save routes,
    // including the inspector and conflict dialog, create a local copy.
    const savingLink = guard?.sources[0]?.link ?? links.current.value
    if (action === 'create' && savingLink.importedTitle) action = 'copy'
    if (!guard) fromList = browsingList() && action !== 'list'
    present(ui.host ?? (ui.inspecting || !exploring ? 'standalone' : 'explore'))
    ui.page = action
    ui.unavailable = null
    ui.selectedWork = null
    ui.upgradeAtmosphere = false
    ui.upgradeEclipses = false
    ui.keepWorkingOpening = false
    ui.currentView = ui.canUseCurrentView = false
    ui.name = ''
    ui.selected = null
    source = undefined
    now = null
    ui.recent = false
    if (action === 'list') {
      exportReturn = undefined
      void run(async () => {
        await refresh()
      })
      return
    }
    const pending = guard?.sources[0]
    const target = pending && pending.link !== links.current.value ? pending : capture()
    const visible = observer.captureScenario(null)
    if (target) {
      source = target
      // A parked sky can be saved during a replacement warning. The view
      // currently on screen belongs to the guide, never the parked original.
      now = target.link === links.current.value && visible.ok ? visible.scenario : null
      // Freeze the displayed instant before awaiting storage. Guarded saves of a
      // parked sky must never borrow the temporary visit's clock or camera.
      if (ui.guided && now) {
        source = { ...target, sky: now }
        ui.currentView = true
      }
      ui.canUseCurrentView = !!now
      const last = observer.lastViewed.value?.flight
      if (last && now?.opening.time.kind === 'absolute' && !ui.inspecting) {
        const since = now.opening.time.utcMs - last.endMs
        ui.recent = since >= 0 && since <= 30000
      }
    }
    const unavailable = ui.error
    void run(async () => {
      if (!target) {
        ui.error = unavailable
        retry = () => begin(action)
        return
      }
      if (ui.guided) {
        if (!(await refresh())) return
        const record = target.link.record
        if (action === 'update' && !record) ui.page = 'create'
        const captured = source!.sky
        const place = captured.sky.exploration?.name
        const suggestion = place
          ? place +
            ' · ' +
            new Date(
              resolveTime(captured.sky.epochUtcMs, captured.opening.time),
            ).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: captured.sky.exploration!.zone,
            })
          : title(captured)
        const base = record?.name ?? target.link.importedTitle ?? suggestion
        ui.name =
          action === 'copy' && record
            ? panel!.suggestCopyName(
                base,
                ui.items.map((row) => row.name),
              )
            : base
        return
      }
      if (action === 'update') {
        if ((!ui.inspecting || guard) && !target.link.diverged) await save(target)
        return
      }
      if (!(await refresh())) return
      const names = ui.items.map((item) => item.name)
      const base = target.link.importedTitle ?? title(target.sky)
      if ((action === 'copy' && !target.link.importedTitle) || names.includes(base))
        ui.name = panel!.suggestCopyName(
          action === 'copy' ? (target.link.record?.name ?? base) : base,
          names,
        )
      else ui.name = base
    })
  }

  // Keep the selected, validated definition fixed from review through
  // confirmation. It carries no workspace, database revision or write token.
  function reviewFile(page: 'importFile' | 'exportFile') {
    if (ui.busy || !ui.host || ui.inspecting) return false
    if (ui.page === 'list') {
      listError = ui.error
      listRetry = ui.retryLabel
    } else if (ui.page !== 'importFile' || page !== 'importFile') return false
    fromList = true
    ui.page = page
    ui.fileTitle = ''
    ui.filePreview = null
    ui.fileChanged = false
    ui.workingOpeningUtcMs = null
    return true
  }

  function reviewImport(file: Blob) {
    if (ui.demo || !reviewFile('importFile')) return
    // Reading a file needs no local library connection, including when
    // My scenarios has already reported that storage is unavailable.
    void run(async () => {
      const request = sequence
      const result = await panel!.readScenarioFile(file)
      if (request !== sequence) return
      if (result.ok) ui.filePreview = result.value
      else ui.error = result.message
    }, false)
  }

  function reviewExport(item: LibrarySummary) {
    if (!reviewFile('exportFile')) return
    loadExport(item)
  }

  function loadExport(item: Pick<LibrarySummary, 'id' | 'revision'>) {
    void run(async () => {
      const request = sequence
      const result = await repository!.read(item.id)
      if (request !== sequence) return
      if (!result.ok) return failure(result, item.id)
      const saved = result.value
      if (saved.revision !== item.revision) {
        ui.error = 'The saved sky changed. Refresh the library and review it again.'
        retry = () => begin('list')
        return
      }
      const origin = links.origin()
      ui.filePreview = panel!.reviewSavedSky(saved.name, saved.scenario)
      ui.fileTitle = ui.filePreview.title
      // A different tab can change the saved definition before listing.
      // Compare to the version being shared, not just our old baseline.
      const working =
        ui.active?.id === item.id
          ? observer.underlyingSky()
          : origin?.link.record?.id === item.id
            ? origin.sky
            : null
      // A divergent checkpoint may belong to a different sky. Only the
      // matching active or parked sky can supply a working opening time.
      ui.workingOpeningUtcMs = working
        ? resolveTime(working.sky.epochUtcMs, working.opening.time)
        : null
      ui.fileChanged =
        !!(working && !sameSettings(working, saved.scenario)) ||
        ui.workspaces.some((work) => work.owner === item.id && work.diverged)
    })
  }

  function downloadFile(draft?: ReturnType<Panel['sharingDraft']>) {
    if (ui.busy || ui.page !== 'exportFile' || !ui.filePreview) return
    const selected = draft && { ...draft, ...(draft.view && { view: { ...draft.view } }) }
    retry = () => downloadFile(selected)
    try {
      const saved = ui.filePreview.scenario
      const reviewed = selected ? panel!.sharedScenario(saved, selected).scenario : saved
      if (!reviewed) {
        ui.error = 'Check the shared location and camera.'
        return
      }
      const result = panel!.encodeScenarioFile(ui.fileTitle, reviewed)
      if (!result.ok) {
        ui.error = result.message
        return
      }
      // Dispatch directly from the click, while browser user activation is live.
      panel!.downloadBlob(result.filename, result.blob)
      back(true)
      ui.notice = 'Download requested · ' + result.filename
    } catch {
      ui.error = 'The download could not start. Try again or cancel.'
    }
  }

  function openFile() {
    const file = ui.filePreview
    if (ui.busy || ui.page !== 'importFile' || !file || ui.demo || ui.inspecting) return
    protect(() => {
      if (ui.filePreview !== file) return
      void run(async () => {
        const request = sequence
        ui.preparing = true
        const result = await observer.activateScenario(file.scenario)
        if (request !== sequence) return
        ui.preparing = false
        if (!result.ok) {
          retry = openFile
          if (result.reason !== 'canceled')
            ui.error =
              result.reason === 'invalid'
                ? 'This file no longer matches the available sky.'
                : result.message
          return
        }
        // Activation gives this visit a fresh, unclaimed baseline. Only an
        // explicit save can attach it to a record, even for identical names.
        links.current.value.importedTitle = file.title
        sync()
        dismiss(true)
        notify(
          ui.canSave
            ? (ui.guided
                ? 'Opened from file. Choose Save observation → Save as new to keep this sky.'
                : 'Opened from file · Save a copy to keep this sky.') +
                (file.scenario.opening.autoplay ? '' : ' Paused · Press Play to begin.')
            : 'Opened from file. Local saving is unavailable.',
        )
      }, false)
    })
  }

  function edit(action: LibraryEdit, item: LibrarySummary) {
    if (ui.busy) return
    reset()
    fromList = true
    ui.page = action
    ui.selected = item
    ui.upgradeAtmosphere = false
    ui.upgradeEclipses = false
    ui.name =
      action === 'duplicate'
        ? panel!.suggestCopyName(
            item.name,
            ui.items.map((row) => row.name),
          )
        : item.name
    if (action !== 'delete') return
    ui.hasCheckpoint = false
    workspaceRevision = null
    void run(async () => {
      const request = sequence
      // Freeze the reviewed revision after our own outstanding writes.
      if (ui.active?.id === item.id) await checkpoints?.flush()
      if (sequence !== request) return
      const checkpoint = await repository!.readCheckpoint(item.id)
      if (request !== sequence) return
      if (checkpoint.ok) {
        ui.hasCheckpoint = true
        workspaceRevision = checkpoint.value.revision
      } else if (versionProblem(checkpoint.reason)) await readUnavailable(item.id, request)
      else if (checkpoint.reason !== 'missing') failure(checkpoint, item.id)
    })
  }

  async function save(
    target: Source,
    snapshot?: { sky: Scenario; update: boolean; name: string; peakUtcMs: number | undefined },
  ) {
    const record = target.link.record
    const sky = snapshot?.sky ?? ui.opening
    if (!sky) return
    const db = repository!
    const updating = snapshot?.update ?? ui.page === 'update'
    if (updating && !record) {
      ui.error = 'This sky needs a new name. Save it as a new observation.'
      return
    }
    const title = snapshot?.name ?? ui.name
    writing = true
    let result: Result<LocalScenario>
    if (updating && record)
      result = ui.replacingOpening
        ? await db.updateWithOpening(record.id, record.revision, sky, snapshot?.name)
        : await db.update(record.id, record.revision, sky)
    else if (checkpoints?.has(target.link)) {
      result = await checkpoints.name(target.link, db, title, sky)
      if (!result.ok) return failure(result)
    } else if (target.link.session && target.link.session.owner !== previousSessionOwner) {
      const session = target.link.session
      if (session.owner !== (record?.id ?? null)) {
        ui.error = 'The working session belongs to a different sky.'
        return
      }
      const transfer = record
        ? await db.copyWithWorkspace(title, sky, session)
        : await db.promote(title, sky, session)
      // A missing checkpoint does not mean its parent scenario was removed.
      if (!transfer.ok) return failure(transfer)
      target.link.session = transfer.value.session
      result = { ok: true, value: transfer.value.record }
    } else result = await db.create(title, sky)
    if (!result.ok) return failure(result, record?.id)
    if (ui.guided) photos.save(result.value, undefined, snapshot?.peakUtcMs)
    bind(target.link, result.value)
    // Explicit Save can beat the autosave debounce. Settle that pending
    // capture against the committed definition before the next navigation.
    if (
      updating &&
      target.link === links.current.value &&
      checkpoints?.unprotected(target.link, true)
    )
      await checkpoints.flush()
    if (!updating && ui.count !== null) ui.count++
    notify('Saved “' + result.value.name + '” in this browser.')
    if (!guard) return dismiss(true)
    // A saved observation contains applied settings only. A temporary visit
    // has no personal writer, and even an ordinary write can be interrupted.
    // Complete the named save, but never silently throw away private text.
    const decision = guard
    if (
      guided &&
      decision.sources[0]?.drafts &&
      (!checkpoints ||
        (checkpoints.owner(target.link) === previousSessionOwner &&
          !(await checkpoints.draftsProtected(target.link, db))))
    ) {
      if (decision !== guard) return
      decision.draftIssue = true
      source = undefined
      ui.warning =
        'Saved “' +
        result.value.name +
        '” with the applied settings. Unfinished fields were not included and could not be verified in the private session. Cancel to keep editing or discard those fields to continue.'
      ui.page = 'guard'
      retry = () => {}
      return
    }
    if (decision === guard) proceed()
  }

  function submit() {
    if (ui.busy || ui.conflict) return
    const target = source
    const upgrading = ui.upgrading
    const upgrades = {
      atmosphere: ui.upgradeAtmosphere && ui.canUpgradeAtmosphere,
      lunarEclipses: ui.upgradeEclipses && ui.canUpgradeEclipses,
    }
    const upgradeLabel = [
      upgrades.atmosphere && 'the new atmosphere',
      upgrades.lunarEclipses && 'eclipse lighting',
    ]
      .filter(Boolean)
      .join(' and ')
    if (target) {
      if (upgrading) {
        const record = target.link.record!
        void run(async () => {
          writing = true
          const result = await repository!.duplicate(record.id, record.revision, ui.name, upgrades)
          if (!result.ok) return failure(result, record.id)
          if (ui.count !== null) ui.count++
          notify(
            'Saved “' +
              result.value.name +
              '” with ' +
              upgradeLabel +
              '. Your current sky is unchanged.',
          )
          dismiss(true)
        })
        return
      }
      void run(() => save(target))
      return
    }
    const item = ui.selected
    const action = ui.page
    if (
      !item ||
      !['rename', 'duplicate', 'delete'].includes(action) ||
      (action === 'delete' && ui.error)
    )
      return
    void run(async () => {
      const db = repository!
      writing = true
      if (action === 'delete') {
        const result = await db.remove(item.id, item.revision, workspaceRevision)
        if (!result.ok) return failure(result, item.id)
        photos.remove(item.id)
        detach(item.id, true)
      } else {
        const result =
          action === 'duplicate'
            ? await db.duplicate(item.id, item.revision, ui.name, upgrades)
            : await db.rename(item.id, item.revision, ui.name)
        if (!result.ok) return failure(result, item.id)
        if (ui.guided) photos.save(result.value, upgrading ? undefined : item)
        if (action === 'rename') links.rename(result.value, item.revision)
      }
      ui.page = 'list'
      const refreshed = await refresh()
      retry = () => begin('list')
      if (refreshed)
        ui.notice =
          action === 'delete'
            ? 'Observation deleted.'
            : action === 'duplicate'
              ? upgrading
                ? 'Saved a copy with ' + upgradeLabel + '.'
                : 'Observation duplicated.'
              : 'Observation renamed.'
    })
  }

  // Protect the active visit and the parked original separately. No discard
  // takes effect until the observer actually commits a replacement.
  function protect(
    proceedWithChange: () => void,
    action: 'replace' | 'guide' | 'restart' | 'apply' = 'replace',
    visit?: VisitChange,
  ) {
    protectDrafts((settingsCovered) =>
      protectSky(proceedWithChange, action, settingsCovered, visit),
    )
  }

  function protectSky(
    proceedWithChange: () => void,
    action: 'replace' | 'guide' | 'restart' | 'apply',
    settingsCovered: boolean,
    visit?: VisitChange,
  ) {
    const visitOnly = action === 'guide'
    const applying = action === 'apply' || action === 'restart'
    const file = ui.page === 'importFile' && !!ui.filePreview
    const sources: Guard['sources'] = []
    const current = sync()
    // Capture can be temporarily blocked by a pending landscape. Use the
    // last committed inputs for protection only. Saving still requires a
    // new successful capture from the live source.
    const sky = current.ok ? current.scenario : observer.underlyingSky()
    // Both a guided switch and a permanent replacement already confirm
    // the trials they would discard. Keep the separate sky prompt for a
    // changed definition or for work that no experiment prompt covers.
    const warnsAboutExperiment = observer.experimentNeedsConfirmation()
    // A temporary inspector can queue a capture just by comparing viewing
    // conditions or undoing an edit. The experiment guard knows whether
    // the trial still differs. Drafts and failed writes stay protected.
    const progressOnly = applying || (visitOnly && observer.inspection.inspecting)
    // The rail already confirmed unapplied setup settings. Keep unrelated
    // raw fields separate from the observation that can be saved by name.
    const drafts =
      observer.hasObservationDrafts(applying || settingsCovered) ||
      (!warnsAboutExperiment && observer.hasInvestigationDrafts())
    if (
      sky &&
      ((action !== 'restart' && changedSky(links.current.value, sky)) ||
        drafts ||
        (!warnsAboutExperiment &&
          checkpoints?.unprotected(links.current.value, progressOnly ? false : 'applied')))
    )
      sources.push({ link: links.current.value, sky, drafts })
    const origin = links.origin()
    if (
      !visitOnly &&
      origin?.sky &&
      (changedSky(origin.link, origin.sky) ||
        origin.hasDrafts ||
        (!observer.visitOrigin.value?.hasExperiment &&
          checkpoints?.unprotected(origin.link, 'applied')))
    )
      sources.push({ link: origin.link, sky: origin.sky, drafts: origin.hasDrafts })
    if (!sources.length) return proceedWithChange()
    if (visitOnly && ui.guided && visit && origin) {
      const name = origin.link.record?.name ?? origin.link.importedTitle
      const place = origin.sky
        ? visitPlace(origin.sky)
        : (observer.visitOrigin.value?.name ?? 'your previous observation')
      const original = name ? '“' + name + '” in ' + place : place
      ui.visitDecision = visitDecision(visit, sources[0]!, original)
    }
    guard = { sources, proceed: proceedWithChange, file, applying }
    // Retain the reviewed import through the guard. Dismissing its owner
    // would release playback and clear the identity checked by openFile.
    fromList = browsingList() || file
    present(ui.host ?? 'standalone')
    showGuard()
  }

  function showGuard() {
    const first = guard!.sources[0]!
    const carry = guard!.applying && first.link === links.current.value
    const kept = carry
      ? [
          first.sky.meteors &&
            'Your authored meteors carry over. Relative times follow the new start.',
          first.sky.aurora && 'Your aurora settings carry over.',
          first.sky.clouds && 'Your cloud settings carry over.',
        ]
          .filter(Boolean)
          .join(' ')
      : ''
    const sky = first.link.record
      ? '“' + first.link.record.name + '”'
      : first.link.importedTitle
        ? '“' + first.link.importedTitle + '” from a file'
        : 'this unnamed sky'
    ui.warning =
      ui.visitDecision?.warning ??
      (first.link !== links.current.value
        ? 'Your previous observation has changes to '
        : 'You have changes to ') +
        sky +
        (kept
          ? '. Continuing replaces the current observation without saving it. ' + kept
          : '. Continuing without saving will discard them. Meteor experiments are separate.')
    ui.page = 'guard'
    void run(async () => {}, false)
  }

  function proceed() {
    if (!guard) return
    guard.sources.shift()
    delete guard.draftIssue
    source = undefined
    if (guard.sources.length) {
      ui.busy = writing = false
      showGuard()
      return
    }
    const { proceed: action, file } = guard
    if (fromList) {
      sequence++
      guard = source = undefined
      ui.busy = writing = false
      ui.page = file ? 'importFile' : 'list'
      reset()
    } else dismiss()
    action()
  }

  function saveInstead() {
    const link = guard?.sources[0]?.link
    if (!link || !ui.canSave) return
    const drafts = guard?.sources[0]?.drafts
    // Pending private text needs the copy transaction, which commits both
    // records before continuing. Save changes alone only writes the sky.
    if (!link.record) begin('create')
    else if (drafts || checkpoints?.unprotected(link) || link.diverged) begin('copy')
    else begin('update')
  }

  function finishWork(commit: () => void) {
    // A review launched from Explore can return straight to the sky.
    // A nested review simply returns to its library list or save form.
    if (fromList || editorReturn || guard) commit()
    else protectDrafts(commit)
  }

  function workPage(
    page: 'discardWork' | 'resumeWork' | 'conflictWork' | 'unavailableWork',
    item: WorkspaceSummary | null,
  ) {
    if (ui.host && source && (ui.page === 'create' || ui.page === 'copy' || ui.page === 'update'))
      editorReturn = { page: ui.page, source }
    // A nested review must not change which list, file or guard owns Back.
    if (!ui.host || browsingList()) fromList = browsingList()
    present(ui.host ?? (exploring ? 'explore' : 'standalone'))
    ui.page = page
    ui.selectedWork = item
    ui.selected = null
    source = undefined
    reset()
  }

  // Reading a problem or pressing Resume never grants permission to remove it.
  // Only the dedicated storage review can issue this one-use reference.
  async function readUnavailable(owner: string | null, request: number) {
    ui.page = 'unavailableWork'
    ui.unavailable = null
    ui.selectedWork = null
    const result = await repository!.reviewUnavailable(owner)
    if (request !== sequence) return
    if (!result.ok) {
      if (result.reason === 'conflict' || result.reason === 'missing') {
        ui.error = 'This work changed. Return to Library to check its current status.'
        ui.retryLabel = ''
        await directory.load(repository!)
      } else if (versionProblem(result.reason)) {
        ui.error = 'This autosave cannot be safely identified. Its contents are protected.'
        ui.retryLabel = ''
      } else {
        failure(result)
        retry = () => refreshReview(owner)
      }
      return
    }
    ui.unavailable = result.value
    directory.flag(result.value)
  }
  function refreshReview(owner: string | null) {
    ui.page = 'unavailableWork'
    ui.unavailable = null
    void run(() => readUnavailable(owner, sequence))
  }
  function reviewUnavailable(owner: string | null) {
    if (!checkpoints || ui.busy) return
    workPage('unavailableWork', null)
    refreshReview(owner)
  }
  function confirmUnavailable() {
    if (ui.page === 'unavailableWork' && ui.unavailable && !ui.busy && !ui.error)
      ui.page = 'discardUnavailable'
  }
  function keepWork() {
    if (writing) return
    if (ui.page === 'discardUnavailable') ui.page = 'unavailableWork'
    back()
  }
  function discardUnavailable() {
    const review = ui.unavailable
    if (!checkpoints || !review || ui.busy || ui.page !== 'discardUnavailable' || ui.error) return
    void run(async () => {
      const request = sequence
      writing = true
      ui.unavailable = null
      // Even an unexpected rejection must never retry a destructive operation.
      retry = () => refreshReview(review.owner)
      const result = await checkpoints.discardUnavailable(repository!, review)
      if (request !== sequence) return
      if (!result.ok) {
        ui.page = 'unavailableWork'
        if (result.reason === 'unavailable') {
          repository?.close()
          repository = undefined
        }
        ui.error =
          result.reason === 'conflict' || result.reason === 'missing'
            ? 'This work changed. Review it again before deciding what to discard.'
            : 'The autosave was not discarded. ' + storageMessage(result.reason)
        ui.retryLabel = 'Review again'
        retry = () => refreshReview(review.owner)
        if (repository) await directory.load(repository)
        return
      }
      const message = 'Unavailable autosave discarded.'
      retry = () => begin('list')
      if (editorReturn) {
        await directory.load(repository!)
        writing = false
        keepWork()
        ui.notice = message
      } else if (fromList) {
        fromList = false
        ui.page = 'list'
        await refresh()
        ui.notice = message
      } else {
        await directory.load(repository!)
        dismiss(true)
        notify(message + ' Your next edit starts a new autosave.')
      }
    })
  }

  // A stale review never turns Retry into permission to remove or replace
  // whatever was saved next. Return to fresh summaries for another decision.
  function workFailure(problem: Exclude<ResumeResult, { ok: true }>) {
    if (problem.reason === 'canceled') return back()
    if (problem.reason === 'unavailable') {
      repository?.close()
      repository = undefined
    }
    const changed = problem.reason === 'missing' || problem.reason === 'conflict'
    ui.error = changed
      ? 'This work changed or was removed. Retry to review what is available now.'
      : problem.message
    if (
      ui.page === 'conflictWork' ||
      ui.page === 'replaceWork' ||
      (ui.host === 'standalone' && !fromList)
    )
      retry = reviewConflict
    else if (
      ui.page === 'discardWork' ||
      changed ||
      problem.reason === 'invalid' ||
      problem.reason === 'incompatible'
    )
      retry = () => begin('list')
  }

  function resume(item: WorkspaceSummary) {
    if (
      !checkpoints ||
      ui.busy ||
      ui.demo ||
      ui.inspecting ||
      ui.isCurrent(item) ||
      ui.isParked(item)
    )
      return
    workPage('resumeWork', item)
    void run(async () => {
      const request = sequence
      const result = await resumeWorkspace(observer, checkpoints, repository!, item, () => {
        if (request !== sequence) return false
        ui.preparing = true
        return true
      })
      if (request !== sequence) return
      ui.preparing = false
      if (!result.ok) {
        if (versionProblem(result.reason)) return readUnavailable(item.owner, request)
        return workFailure(result)
      }
      sync()
      dismiss(true)
      notify('Work resumed · Paused')
    })
  }

  function reviewDiscard(item: WorkspaceSummary) {
    if (!checkpoints || ui.busy) return
    workPage('discardWork', item)
    // No write until the separate destructive confirmation.
    void run(async () => {}, false)
  }
  function reviewConflict() {
    if (!checkpoints || ui.busy) return
    workPage('conflictWork', null)
    void run(async () => {
      const request = sequence
      await directory.load(repository!)
      if (request !== sequence) return
      const owner = currentOwner()
      if (ui.workspaceProblems.some((p) => p.owner === owner && p.reviewable))
        return readUnavailable(owner, request)
      ui.selectedWork = ui.workspaces.find((work) => work.owner === owner) ?? null
      if (!ui.selectedWork || ui.workError || !ui.canResolve) {
        ui.error =
          ui.workError ||
          'The previous work is no longer available for replacement. Your current work is still in this tab.'
        retry = reviewConflict
      }
    })
  }

  function changeWork(action: 'discardWork' | 'replaceWork') {
    const item = ui.selectedWork
    if (!checkpoints || !item || ui.page !== action || ui.busy || ui.error) return
    void run(async () => {
      writing = true
      const result =
        action === 'discardWork'
          ? await checkpoints.discard(repository!, item)
          : await checkpoints.replace(repository!, item)
      if (!result.ok) {
        if (versionProblem(result.reason)) {
          writing = false
          return readUnavailable(item.owner, sequence)
        }
        return workFailure(result)
      }
      ui.selectedWork = null
      const message =
        action === 'discardWork'
          ? 'Unfinished work discarded.'
          : 'Previous work replaced. Current work autosaved.'
      if (editorReturn) {
        await directory.load(repository!)
        writing = false
        keepWork()
        ui.notice = message
      } else if (fromList) {
        ui.page = 'list'
        fromList = false
        await refresh()
        ui.notice = message
      } else {
        await directory.load(repository!)
        dismiss(true)
        notify(message)
      }
    })
  }

  // Discovery has its own cancellation token. A late preview cannot replace
  // a list or interrupt an action that has taken over the dialog.
  let exploring = false
  function explore(open: boolean) {
    exploring = open
    if (!open) directory.cancel()
    else void directory.load(repository)
  }
  watch(
    () => links.current.value.session?.revision,
    (revision) => {
      if (revision) storageError.value = ''
      if (exploring && !ui.busy && (!ui.host || ui.page === 'list')) void directory.load(repository)
    },
  )

  function open(item: LibrarySummary) {
    openId(item.id, false, ui.guided ? item.revision : undefined)
  }

  function openId(id: string, approved = false, expected?: string) {
    void run(async () => {
      const request = sequence
      const result = await repository!.read(id)
      if (request !== sequence) return
      if (!result.ok) return failure(result, id)
      if (expected && result.value.revision !== expected) {
        ui.error = 'The saved observation changed. Refresh the library and preview it again.'
        ui.retryLabel = 'Refresh'
        retry = () => begin('list')
        return
      }
      if (!approved) {
        ui.busy = false
        protect(() => openId(id, true, expected))
        return
      }
      ui.preparing = true
      const activated = await observer.activateScenario(result.value.scenario)
      if (request !== sequence) return
      if (!activated.ok) {
        if (activated.reason !== 'canceled')
          ui.error =
            activated.reason === 'invalid'
              ? (activated.issues[0]?.message ?? 'Invalid scenario.')
              : activated.message
        return
      }
      bind(links.current.value, result.value)
      dismiss(true)
    })
  }

  onBeforeUnmount(() => {
    sequence++
    directory.cancel()
    photos.dispose()
    repository?.close()
  })
  return { ui, sync, protect, explore }
}
