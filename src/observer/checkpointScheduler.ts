import type { WorkingSnapshot } from '../persistence/workspace'
import type { WorkspaceCapture } from './workspaceCapture'
import { sameSettings } from './workProtection'

const quietMs = 700
const maximumMs = 5000
export type CheckpointActivity = 'pending' | 'saving' | 'settled'

interface CheckpointHooks {
  capture(): Promise<WorkspaceCapture>
  write(snapshot: WorkingSnapshot, signal: AbortSignal): Promise<boolean>
  saved?: WorkingSnapshot
  onFailure?(failure: Exclude<WorkspaceCapture, { ok: true }> | Error): void
  activity?(phase: CheckpointActivity, success?: boolean): void
}

export type CheckpointScheduler = ReturnType<typeof createCheckpointScheduler>

/** One scheduler belongs to one visit. Its caller decides when a workspace
 * warrants protection and owns any storage session returned by a write. */
export function createCheckpointScheduler(hooks: CheckpointHooks) {
  const owner = new AbortController()
  const { signal } = owner
  let saved = hooks.saved
  let edits = 0
  let applied = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let deadline = 0
  let due = 0
  let queued: { capture: Promise<WorkspaceCapture | Error>; revision: number } | undefined
  let running: Promise<boolean> | undefined

  // A drag can move the quiet deadline, but cannot continually postpone the
  // first edit. At most one timer is alive and idle visits have none.
  function mark() {
    if (signal.aborted) return
    edits++
    const now = performance.now()
    if (timer === undefined) {
      deadline = now + maximumMs
      timer = setTimeout(tick, quietMs)
      if (!running) hooks.activity?.('pending')
    }
    due = Math.min(deadline, now + quietMs)
  }
  function tick() {
    const remaining = due - performance.now()
    if (remaining > 0) timer = setTimeout(tick, Math.ceil(remaining))
    else void flush()
  }
  function cancelPending() {
    clearTimeout(timer)
    timer = undefined
  }

  function failure(error: unknown) {
    return error instanceof Error ? error : new Error('Checkpoint interrupted.')
  }
  async function capture() {
    try {
      return await hooks.capture()
    } catch (error) {
      return failure(error)
    }
  }

  // A later write needs the session revision from the prior transaction.
  // Permit one active attempt and collapse any waiting flushes to the newest.
  async function run() {
    let success = false
    while (queued) {
      const next = queued
      queued = undefined
      const result = await next.capture
      if (signal.aborted) break
      success = false
      // Report delayed failures in the same order as the writes. An earlier
      // success must never clear the error for a more recent capture.
      if (result instanceof Error || !result.ok) {
        hooks.onFailure?.(result)
        continue
      }
      const { snapshot } = result
      try {
        success = sameSettings(saved, snapshot)
        if (!success) {
          hooks.activity?.('saving')
          success = await hooks.write(snapshot, signal)
        }
        if (success && !signal.aborted) {
          saved = snapshot
          applied = next.revision
        }
      } catch (error) {
        if (!signal.aborted) hooks.onFailure?.(failure(error))
      }
    }
    running = undefined
    if (!signal.aborted) hooks.activity?.(timer === undefined ? 'settled' : 'pending', success)
    return success && !signal.aborted
  }
  function flush() {
    if (signal.aborted) return Promise.resolve(false)
    cancelPending()
    // Start capture in the caller's turn, before a transition removes an
    // editor or a hidden page stops receiving animation frames.
    queued = { revision: ++edits, capture: capture() }
    running ??= run()
    return running
  }
  function retire() {
    cancelPending()
    queued = undefined
    saved = undefined
    owner.abort()
  }
  return {
    mark,
    flush,
    cancelPending,
    retire,
    drain: () => running ?? Promise.resolve(!signal.aborted && applied === edits),
    get dirty() {
      return !signal.aborted && applied !== edits
    },
    get newerEdits() {
      return timer !== undefined || queued !== undefined
    },
    get pending() {
      return timer !== undefined || !!running
    },
  }
}
