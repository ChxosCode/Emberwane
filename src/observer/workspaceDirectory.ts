import { shallowRef } from 'vue'
import type {
  Failure,
  Library,
  UnavailableReview,
  WorkspaceListing,
  WorkspaceSummary,
} from '../persistence'
import type { AutomaticCheckpoints, CheckpointStatus } from './automaticCheckpoints'
import type { useScenarioLinks } from './scenarioLinks'
import { storageMessage, versionProblem, unavailableMessage } from './workspaceFeedback'
import { autosavedAt } from '../components/workspaceLabels'

export function statusText(status?: CheckpointStatus) {
  if (status?.unsaved)
    return 'Current edits are only in this tab. Your next edit starts autosaving.'
  switch (status?.phase) {
    case 'pending':
      return 'Private work pending'
    case 'saving':
      return 'Saving private work…'
    case 'saved':
      return status.modifiedAt === null
        ? 'Private work autosaved'
        : autosavedAt({ modifiedAt: status.modifiedAt }, 'Autosaved private work ·')
    default:
      return ''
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
  // Fast discovery deliberately skips meteor regeneration. If a full read
  // fails, recheck only that slot until it becomes healthy or disappears.
  const suspect = new Set<string | null>()
  function flag({ owner, reason }: UnavailableReview) {
    cancel()
    suspect.add(owner)
    const { items, problems } = listing.value
    listing.value = {
      items: items.filter((item) => item.owner !== owner),
      problems: [
        ...problems.filter((item) => item.owner !== owner),
        {
          owner,
          reason,
          ok: false,
          reviewable: true,
          message: unavailableMessage(reason),
        },
      ],
    }
  }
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
    let failure: Failure['reason'] | undefined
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
        if (!connection.ok) {
          failure = connection.reason
          throw Error()
        }
        repository = connection.value
      }
      const result = await repository.listWorkspaces()
      if (request !== sequence || link !== links.current.value) return
      if (!result.ok) {
        failure = result.reason
        throw Error()
      }
      const owner = link.record?.id ?? null
      const status = checkpoints.status.value
      if (
        status.scope === 'workspace' &&
        status.issue &&
        (status.issue === 'invalid' || status.issue === 'incompatible')
      )
        suspect.add(owner)
      const items = [...result.value.items]
      const problems = [...result.value.problems]
      let verified = false
      for (const key of suspect) {
        const index = items.findIndex((item) => item.owner === key)
        const summary = items[index]
        if (!summary) {
          if (!problems.some((row) => row.owner === key)) suspect.delete(key)
          continue
        }
        const check = await repository.readCheckpoint(key)
        if (request !== sequence || link !== links.current.value) return
        if (!check.ok && versionProblem(check.reason)) {
          items.splice(index, 1)
          problems.push({
            ok: false,
            owner: key,
            reason: check.reason,
            reviewable: true,
            message: unavailableMessage(check.reason),
          })
        } else if (
          check.ok &&
          check.value.workspaceId === summary.workspaceId &&
          check.value.revision === summary.revision
        ) {
          if (key === owner) verified = true
          suspect.delete(key)
        } else throw Error()
      }
      listing.value = { items, problems }
      const item = items.find((work) => work.owner === owner)
      const problem = problems.find((row) => row.owner === owner)
      checkpoints.review(item, session, problem?.reason, verified)
    } catch {
      if (request === sequence) {
        listing.value = empty
        error.value = failure
          ? storageMessage(failure)
          : 'Could not check for unfinished work. Your current sky is still available.'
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
  return { listing, busy, error, load, cancel, isParked, flag }
}
