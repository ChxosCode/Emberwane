/** Native form validation visits every invalid input. Only the field that
 * Observation settings will reveal and focus should announce its error. */
export function shouldCommitDraft(event: Event) {
  if (event.type === 'invalid') {
    const input = event.currentTarget as HTMLInputElement
    return input.form?.querySelector('input:invalid') === input
  }
  if (event instanceof FocusEvent) {
    if (
      event.relatedTarget instanceof Element &&
      event.relatedTarget.closest('[data-resize-editor]')
    )
      return false
    // WebKit can send focus to the surrounding HUD on a button click or
    // tap. The pressed layout control still owns this blur in that case.
    if (document.querySelector('[data-resize-editor]:active')) return false
    if (document.querySelector('dialog[data-interruption][open]')) return false
  }
  return true
}
