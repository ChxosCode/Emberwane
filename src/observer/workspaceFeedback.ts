import type { Failure } from '../persistence'
import type { CheckpointStatus } from './automaticCheckpoints'

type Reason = Failure['reason']
export type WorkAction = 'Review work' | 'Retry autosave' | 'Retry storage' | 'Save a copy' | ''
export type Advice = { message: string; action: WorkAction; canSave: boolean }

// Connection failures apply to the whole library. Never suggest deleting a
// study or saving a second record to a database that cannot be used.
export function storageMessage(reason: Reason) {
  switch (reason) {
    case 'blocked':
      return 'Another tab is blocking the library. Protect edits in other Emberwane tabs, close them and retry.'
    case 'incompatible':
      return 'This library requires a newer version of Emberwane.'
    case 'invalid':
      return 'This browser’s library could not be read. Its contents have been left in place.'
    case 'quota':
      return 'Browser storage is full. Free some space without clearing this site’s data, then retry.'
    case 'unavailable':
      return 'Browser storage is unavailable. Keep this tab open and retry when access returns.'
    default:
      return 'The storage operation was interrupted. Keep this tab open and retry.'
  }
}
export function versionProblem(reason: string) {
  return reason === 'invalid' || reason === 'incompatible'
}

export function workAdvice(status?: CheckpointStatus): Advice {
  if (status?.phase === 'conflict')
    return {
      message: 'Another version of this work exists. Autosave is paused.',
      action: 'Review work',
      canSave: true,
    }
  if (!status?.issue || status.issue === 'transition' || status.issue === 'not-ready')
    return { message: '', action: '', canSave: true }
  if (status.phase === 'saving')
    return { message: 'Retrying autosave. Keep this tab open.', action: '', canSave: false }
  const { issue, scope } = status
  if (scope === 'capture') {
    return {
      message: 'This edit could not be autosaved. Check your settings and keep this tab open.',
      action: 'Retry autosave',
      canSave: true,
    }
  }
  if (issue === 'incompatible' || issue === 'invalid') {
    if (scope === 'library')
      return { message: storageMessage(issue) + ' Keep this tab open.', action: '', canSave: false }
    return {
      message:
        issue === 'incompatible'
          ? 'Autosave paused. Existing work needs another version of Emberwane.'
          : 'Autosave paused. The existing work could not be read.',
      action: 'Review work',
      canSave: true,
    }
  }
  switch (issue) {
    case 'missing':
      return {
        message: 'The saved work was removed. Keep your edits in a separate copy.',
        action: 'Save a copy',
        canSave: true,
      }
    case 'quota':
      return {
        message: 'Storage full. Latest edits are only in this tab. Free space and retry.',
        action: 'Retry autosave',
        canSave: false,
      }
    case 'blocked':
    case 'unavailable':
      return { message: storageMessage(issue), action: 'Retry storage', canSave: false }
    default:
      return {
        message: 'Work could not be autosaved. Keep this tab open.',
        action: 'Retry autosave',
        canSave: true,
      }
  }
}

export function unavailableMessage(reason: Reason) {
  return reason === 'incompatible'
    ? 'This version of Emberwane cannot reopen the autosave. A compatible version may still be able to read it.'
    : 'Emberwane could not read this autosave. Its contents have been left in place.'
}
