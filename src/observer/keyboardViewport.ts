// Touch browsers can focus a button on mousedown and hit-test the same
// coordinates again on mouseup. Scrolling to reveal its row in between loses
// the tap. Keep repositioning for keyboard focus, text edits and resizes.
export function trackEditorFocus(root: HTMLElement, reveal: () => void, drawer?: HTMLElement) {
  const onFocus = (event: FocusEvent) => {
    if (event.target instanceof Element && event.target.matches('button:not(:focus-visible)'))
      return
    reveal()
  }
  const resize = new ResizeObserver(reveal)
  resize.observe(root)
  if (drawer) resize.observe(drawer)
  root.addEventListener('focusin', onFocus)
  return () => {
    resize.disconnect()
    root.removeEventListener('focusin', onFocus)
  }
}

// A zoom or rotation can move focus into a different scroll area. Test both
// ends against sticky headers and let scroll-padding provide the clearance.
function revealAfterResize(field: Element) {
  const area = field.closest('dialog[open], .ui-drawer, .ui-deck')
  if (!area || field === area || field.closest('[inert]')) return
  const r = field.getBoundingClientRect()
  const visible = (y: number) => field.contains(document.elementFromPoint(r.left + r.width / 2, y))
  if (r.height && (!visible(r.top + 1) || !visible(r.bottom - 1)))
    field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

// A keyboard may pan the layout as well as cover its bottom. In the fully
// panned case there is still an occlusion even though the bottom inset is 0.
// Ignore pinch magnification, subpixel rounding and transient empty frames.
export function keyboardBounds(
  layoutHeight: number,
  viewport: Pick<VisualViewport, 'scale' | 'offsetTop' | 'height'>,
) {
  const { scale, offsetTop, height } = viewport
  const covered = layoutHeight - height
  if (scale !== 1 || height <= 0 || covered < 1) return null
  const top = Math.min(covered, Math.max(0, offsetTop))
  return { top, bottom: covered - top, height }
}

export function revealEditor(field: HTMLElement) {
  // Keep a short correction with its input. Some rows (e.g. wind vectors)
  // use display:contents. If the row cannot fit, prioritize the input.
  const row = field.closest<HTMLElement>('.number-field, .field')
  const target = row?.classList.contains('embedded') ? row.parentElement : row
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

export function trackKeyboard() {
  const viewport = window.visualViewport
  if (!viewport) return () => {}
  const root = document.documentElement
  let frame = 0
  let resized = false
  function measure() {
    if (!viewport) return
    const field = document.activeElement
    const editing =
      field instanceof HTMLElement &&
      field.matches(
        'input:not([type=range], [type=checkbox], [type=radio]), textarea, [contenteditable=true]',
      )
    const bounds = editing ? keyboardBounds(window.innerHeight, viewport) : null
    root.style.setProperty('--keyboard-top', (bounds?.top ?? 0) + 'px')
    root.style.setProperty('--keyboard-inset', (bounds?.bottom ?? 0) + 'px')
    // Below two toolbars, playback and one complete field, the map panel's
    // own navigation takes priority over the global toolbar.
    root.toggleAttribute('data-short-keyboard', !!bounds && bounds.height < 280)
    if (bounds && editing) {
      root.dataset.keyboard = field.closest('dialog')
        ? 'dialog'
        : field.closest('.map-panel')
          ? 'map'
          : 'inspection'
      revealEditor(field)
    } else {
      const closed = editing && !!root.dataset.keyboard
      delete root.dataset.keyboard
      if ((resized || closed) && viewport.scale === 1 && field) revealAfterResize(field)
    }
    resized = false
  }
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }
  function resize() {
    resized = true
    schedule()
  }
  window.addEventListener('resize', resize)
  viewport.addEventListener('resize', schedule)
  viewport.addEventListener('scroll', schedule)
  document.addEventListener('focusin', schedule)
  document.addEventListener('focusout', schedule)
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', resize)
    viewport.removeEventListener('resize', schedule)
    viewport.removeEventListener('scroll', schedule)
    document.removeEventListener('focusin', schedule)
    document.removeEventListener('focusout', schedule)
    delete root.dataset.keyboard
    root.removeAttribute('data-short-keyboard')
    for (const property of ['--keyboard-top', '--keyboard-inset'])
      root.style.removeProperty(property)
  }
}
