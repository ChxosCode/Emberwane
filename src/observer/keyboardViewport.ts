// The iOS keyboard can cover the bottom of a fixed layout without resizing it.
// Do not mistake pinch magnification for an occluding keyboard.
export function trackKeyboard() {
  const viewport = window.visualViewport
  if (!viewport) return () => {}
  const root = document.documentElement
  let frame = 0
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
  }
  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }
  viewport.addEventListener('resize', schedule)
  viewport.addEventListener('scroll', schedule)
  document.addEventListener('focusin', schedule)
  document.addEventListener('focusout', schedule)
  return () => {
    cancelAnimationFrame(frame)
    viewport.removeEventListener('resize', schedule)
    viewport.removeEventListener('scroll', schedule)
    document.removeEventListener('focusin', schedule)
    document.removeEventListener('focusout', schedule)
  }
}
