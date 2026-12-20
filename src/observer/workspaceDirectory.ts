import { shallowRef } from 'vue'
import type { Library, WorkspaceListing, WorkspaceSummary } from '../persistence'
import type { AutomaticCheckpoints, CheckpointStatus } from './automaticCheckpoints'
import type { useScenarioLinks } from './scenarioLinks'
import { autosavedAt } from '../components/workspaceLabels'

export function statusText(status?: CheckpointStatus) {
  switch (status?.phase) {
    case 'pending':
      return 'Changes pending'
    case 'saving':
      return 'Saving work…'
    case 'saved':
      return status.modifiedAt === null
        ? 'Work autosaved'
        : autosavedAt({ modifiedAt: status.modifiedAt })
    default:
      return ''
  }
}

export function issueText(status?: CheckpointStatus) {
  if (status?.phase === 'conflict')
    return 'Another version of this work exists. Autosave is paused.'
  if (status?.phase !== 'failed') return ''
  switch (status.issue) {
    case 'quota':
      return 'Browser storage is full. Your latest work is only in this tab.'
    case 'unavailable':
    case 'blocked':
      return 'Browser storage is unavailable. Keep this tab open.'
    case 'missing':
      return 'The saved work was removed. Save a copy to keep your edits.'
    case 'invalid':
    case 'incompatible':
      return 'Autosave unavailable. The previous work is protected.'
    default:
      return 'Your work could not be autosaved. Keep this tab open.'
  }
}

// Browsing Explore must not create an empty database or eagerly load the
// library UI. My scenarios can always perform an explicit full lookup.
async function existingLibrary() {
  if (!globalThis.indexedDB?.databases) return null
  const names = await indexedDB.databases()
  if (!names.length) return
  const { libraryDatabaseName, openLibrary } = await import('../persistence')
  if (!names.some((row) => row.name === libraryDatabaseName)) return
  return openLibrary({ existingOnly: true })
}

const empty: WorkspaceListing = { items: [], problems: [] }
export function workspaceDirectory(
  links: ReturnType<typeof useScenarioLinks>,
  checkpoints?: AutomaticCheckpoints,
) {
  const listing = shallowRef(empty)
  const busy = shallowRef(false)
  const error = shallowRef('')
  let sequence = 0
  function cancel() {
    sequence++
    busy.value = false
  }
  async function load(repository?: Library) {
    if (!checkpoints) return
    const request = ++sequence
    busy.value = true
    error.value = ''
    const link = links.current.value
    const session = link.session
    let local: Library | undefined
    try {
      if (!repository) {
        const connection = await existingLibrary()
        if (connection?.ok) local = connection.value
        if (request !== sequence) return
        if (!connection || (!connection.ok && connection.reason === 'missing')) {
          listing.value = empty
          if (connection !== null && links.current.value === link)
            checkpoints.review(undefined, session)
          return
        }
        if (!connection.ok) throw Error()
        repository = connection.value
      }
      const result = await repository.listWorkspaces()
      if (request !== sequence || link !== links.current.value) return
      if (!result.ok) throw Error()
      listing.value = result.value
      const item = result.value.items.find((work) => work.owner === (link.record?.id ?? null))
      const problem = result.value.problems.find((row) => row.owner === (link.record?.id ?? null))
      checkpoints.review(item, session, problem?.reason)
    } catch {
      if (request === sequence) {
        listing.value = empty
        error.value = 'Could not check for unfinished work. Your current sky is still available.'
      }
    } finally {
      local?.close()
      if (request === sequence) busy.value = false
    }
  }

  function isParked(item: WorkspaceSummary) {
    const origin = links.origin()?.link.session
    return (
      !!origin &&
      origin.owner === item.owner &&
      origin.workspaceId === item.workspaceId &&
      origin.revision === item.revision
    )
  }
  return { listing, busy, error, load, cancel, isParked }
}
