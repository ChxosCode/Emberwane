import type { Failure, Library, ResumedWorkspace, WorkspaceSummary } from '../persistence'
import type { AutomaticCheckpoints } from './automaticCheckpoints'
import type { useObserver } from './useObserver'
import { previousSessionOwner } from './previousSession'

type Observer = Pick<ReturnType<typeof useObserver>, 'restoreReviewedWorkspace' | 'links'>
export type ResumeResult =
  { ok: true } | Failure | { ok: false; reason: 'canceled' | 'failed'; message: string }

// A read does not grant authority to write. Recheck the displayed revision,
// identity and parent after the cancellable downloads and numerical work.
// Only a verified first frame can transfer the provisional session.
export async function resumeWorkspace(
  observer: Observer,
  checkpoints: AutomaticCheckpoints,
  db: Library,
  item: WorkspaceSummary,
  start: () => boolean,
): Promise<ResumeResult> {
  const read = await db.readCheckpoint(item.owner)
  if (!read.ok) return read
  if (read.value.workspaceId !== item.workspaceId || read.value.revision !== item.revision)
    return {
      ok: false,
      reason: 'conflict',
      message: 'This work has changed. Review the latest version.',
    }
  if (!start()) return { ok: false, reason: 'canceled', message: 'Canceled.' }
  const handoff: { work?: ResumedWorkspace; problem?: Failure } = {}
  let adopted = false
  try {
    const result = await observer.restoreReviewedWorkspace(read.value.snapshot, async (signal) => {
      const reviewed = await db.resumeWork(item)
      if (!reviewed.ok) {
        handoff.problem = reviewed
        throw new Error(reviewed.message)
      }
      if (signal.aborted) {
        db.releaseCheckpoint(reviewed.value.session)
        signal.throwIfAborted()
      }
      handoff.work = reviewed.value
    })
    if (!result.ok)
      return (
        handoff.problem ?? {
          ok: false,
          reason: result.reason,
          message: result.message ?? 'This work could not be reconstructed.',
        }
      )
    const resumed = handoff.work
    if (!resumed) throw new Error('Missing reviewed workspace.')
    const link = observer.links.current.value
    // Ordinary Open adopts the latest saved opening. Resume must keep the
    // working sky and its own opening even if the saved record has changed.
    link.record = resumed.record
    link.diverged = item.diverged
    // Resume establishes a new baseline. Viewing that exact private sky
    // does not itself create an unsaved edit or require a naming prompt.
    link.custom = !resumed.record && item.owner !== previousSessionOwner
    adopted = checkpoints.adopt(link, resumed)
    if (!adopted)
      return { ok: false, reason: 'conflict', message: 'Your work changed while resuming.' }
    return { ok: true }
  } finally {
    if (!adopted && handoff.work) db.releaseCheckpoint(handoff.work.session)
  }
}
