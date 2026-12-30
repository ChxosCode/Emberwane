import type { Checkpoint, WorkingSnapshot, WorkspaceSession } from '../persistence'
import { libraryDatabaseName, previousSessionOwner } from '../persistence/databaseName'
export { previousSessionOwner }

export function ordinaryReplay(snapshot: WorkingSnapshot) {
  return (
    snapshot.kind === 'flight' &&
    !!snapshot.investigation.flight.guided &&
    !snapshot.investigation.train &&
    !snapshot.investigation.recovery
  )
}

export function hasPrivateDrafts(snapshot: WorkingSnapshot) {
  return !!(
    snapshot.observation.drafts.length ||
    snapshot.investigation?.drafts.length ||
    snapshot.previous?.drafts.length
  )
}

// Protect unfinished text across a change of sky in this tab as well as a
// reload. Only the explicitly resumed visit can keep editing those fields.
export function replaceableSession(checkpoint: Checkpoint): WorkspaceSession | null {
  const { owner, revision, workspaceId, snapshot } = checkpoint
  if (
    owner !== previousSessionOwner ||
    (snapshot.kind !== 'observation' && !ordinaryReplay(snapshot)) ||
    snapshot.previous ||
    hasPrivateDrafts(snapshot)
  )
    return null
  return { owner, revision, workspaceId }
}

// Discovery must neither create a library nor load the storage code on a
// first visit. Browsers without databases() can still use explicit Library.
export async function existingLibrary() {
  if (!globalThis.indexedDB?.databases) return null
  const names = await indexedDB.databases()
  if (!names.length) return
  if (!names.some((row) => row.name === libraryDatabaseName)) return
  const { openLibrary } = await import('../persistence')
  return openLibrary({ existingOnly: true })
}

// Freeze only the identity present when this tab started. A later Library
// refresh cannot give a stale tab permission to overwrite a competing edit.
// On an interrupted read, use insert-only protection until explicit review.
export async function previousAtStartup(): Promise<WorkspaceSession | null> {
  try {
    const result = await existingLibrary()
    if (!result?.ok) return null
    try {
      const work = await result.value.readCheckpoint(previousSessionOwner)
      return work.ok ? replaceableSession(work.value) : null
    } finally {
      result.value.close()
    }
  } catch {
    return null
  }
}
