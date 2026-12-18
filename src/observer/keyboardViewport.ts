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
  const area = field.closest(
    'dialog[open], .map-panel, .compact-inspector :is(.ui-deck, .ui-drawer)',
  )
  if (!area || field === area || field.closest('[inert]')) return
  const r = field.getBoundingClientRect()
  const visible = (y: number) => field.contains(document.elementFromPoint(r.left + r.width / 2, y))
  if (r.height && (!visible(r.top + 1) || !visible(r.bottom - 1)))
    field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

// The iOS keyboard can cover the bottom of a fixed layout without resizing it.
// Do not mistake pinch magnification for an occluding keyboard.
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
      field instanceof HTMLElement && field.matches('input,textarea,[contenteditable]')
    const inset =
      editing && viewport.scale === 1
        ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
        : 0
    root.style.setProperty('--keyboard-inset', inset + 'px')
    root.style.setProperty('--available-height', inset ? viewport.height + 'px' : '100dvh')
    if (inset && editing) field.scrollIntoView({ block: 'nearest' })
    else if (resized && viewport.scale === 1 && field) revealAfterResize(field)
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
  }
}
