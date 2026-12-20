import { expect, it } from 'vitest'
import type { CheckpointStatus } from './automaticCheckpoints'
import { storageMessage, workAdvice } from './workspaceFeedback'
import { statusText } from './workspaceDirectory'

function failed(
  issue: CheckpointStatus['issue'],
  scope: NonNullable<CheckpointStatus['scope']> = 'library',
): CheckpointStatus {
  return { phase: 'failed', issue, scope, blocked: false, modifiedAt: 0 }
}

it.each(['invalid', 'incompatible'] as const)(
  'distinguishes %s private work from a capture or whole-library problem',
  (reason) => {
    expect(workAdvice(failed(reason, 'workspace'))).toMatchObject({
      action: 'Review work',
      canSave: true,
    })
    expect(workAdvice(failed(reason, 'capture'))).toMatchObject({ action: 'Retry autosave' })
    expect(workAdvice(failed(reason))).toMatchObject({ action: '', canSave: false })
  },
)
it('only offers storage actions that can resolve the failure', () => {
  expect(workAdvice(failed('blocked'))).toMatchObject({
    action: 'Retry storage',
    message: expect.stringMatching(/tab/),
    canSave: false,
  })
  expect(workAdvice(failed('unavailable'))).toMatchObject({
    action: 'Retry storage',
    canSave: false,
  })
  expect(workAdvice(failed('quota'))).toMatchObject({
    action: 'Retry autosave',
    message: expect.stringMatching(/full/),
    canSave: false,
  })
  expect(storageMessage('quota')).toContain('without clearing')
  expect(workAdvice(failed('interrupted')).action).toBe('Retry autosave')
  expect(workAdvice(failed('missing', 'workspace')).action).toBe('Save a copy')
  expect(workAdvice({ ...failed('conflict', 'workspace'), phase: 'conflict' }).action).toBe(
    'Review work',
  )
})
it('never reports success for a pending retry or current edits left after removal', () => {
  const failure = failed('quota')
  expect(workAdvice({ ...failure, phase: 'pending' }).message).toContain('full')
  expect(workAdvice({ ...failure, phase: 'saving' })).toMatchObject({
    message: expect.stringMatching(/Retrying/),
    action: '',
  })
  const live = {
    phase: 'idle',
    issue: null,
    modifiedAt: null,
    blocked: false,
    unsaved: true,
  } as const
  expect(statusText(live)).toContain('only in this tab')
  expect(workAdvice(live).message).toBe('')
  expect(workAdvice({ ...live, issue: 'transition', phase: 'pending' }).action).toBe('')
})
