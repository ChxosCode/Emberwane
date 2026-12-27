// Only while a nonmodal reading is visible, track the parts of the HUD
// underneath it. A fully covered drawer also covers its scrolled-out inputs.
// Let the browser track moving markers instead of measuring every animation frame.
const targets = [
  'button',
  'input',
  'select',
  'textarea',
  'summary',
  'a[href]',
  '[tabindex]',
  '.hint',
  '.flight-stack',
  '.study-stack',
  '.scientific-summary',
  '.flyout',
  '.study-flyout',
  '.flight-chart',
  '.study-chart',
  '.ui-drawer',
  '.ui-scroll',
].join(',')

export function watchReadingCoverage(panel: HTMLElement, hud: HTMLElement) {
  const covered = 'data-behind-reading'
  const tracked = new Set<Element>()
  let observer: IntersectionObserver
  let margin = ''
  function position() {
    const rect = panel.getBoundingClientRect()
    // Shrink the viewport to the reading's footprint. Round outwards to
    // include the fractional edges of a panel aligned to the same column.
    const next = [
      -Math.floor(rect.top),
      Math.ceil(rect.right) - innerWidth,
      Math.ceil(rect.bottom) - innerHeight,
      -Math.floor(rect.left),
    ]
      .map((inset) => inset + 'px')
      .join(' ')
    if (margin === next) return
    margin = next
    observer?.disconnect()
    observer = new IntersectionObserver(
      (entries, source) => {
        if (source !== observer) return
        for (const { target, boundingClientRect: box, intersectionRect: overlap } of entries) {
          if (!tracked.has(target)) continue
          // An edge marker may be partly outside the viewport. Only its
          // visible portion has to fit behind the reading.
          const hidden =
            overlap.width > 0 &&
            overlap.height > 0 &&
            overlap.left <= Math.max(0, box.left) + 0.5 &&
            overlap.top <= Math.max(0, box.top) + 0.5 &&
            overlap.right >= Math.min(innerWidth, box.right) - 0.5 &&
            overlap.bottom >= Math.min(innerHeight, box.bottom) - 0.5
          if (hidden && target.contains(document.activeElement))
            panel.querySelector('button')?.focus({ preventScroll: true })
          target.toggleAttribute(covered, hidden)
        }
      },
      { rootMargin: margin, threshold: [0, 0.5, 0.999, 1] },
    )
    for (const target of tracked) observer.observe(target)
  }

  const resize = new ResizeObserver(position)
  resize.observe(panel)
  resize.observe(hud)
  function sync() {
    const controls = new Set(hud.querySelectorAll(targets))
    for (const target of tracked) {
      if (!controls.has(target)) {
        observer.unobserve(target)
        resize.unobserve(target)
        target.removeAttribute(covered)
        tracked.delete(target)
      }
    }
    for (const target of controls) {
      if (tracked.has(target) || target.closest('dialog,[popover]')) continue
      // Opening or folding Sky and Activity can move the reading to
      // another edge without changing its own dimensions.
      if (target.matches('.map-panel')) resize.observe(target)
      tracked.add(target)
      observer.observe(target)
    }
  }
  position()
  sync()
  // Track mounting and teleporting only. Ignore frame-by-frame changes
  // to marker positions, classes and values.
  const changes = new MutationObserver((records) => {
    if (
      records.some(({ addedNodes, removedNodes }) =>
        [...addedNodes, ...removedNodes].some(
          (n) => n instanceof HTMLElement && (n.matches(targets) || n.querySelector(targets)),
        ),
      )
    )
      sync()
  })
  changes.observe(hud, { subtree: true, childList: true })
  return () => {
    changes.disconnect()
    resize.disconnect()
    observer.disconnect()
    for (const target of tracked) target.removeAttribute(covered)
    tracked.clear()
  }
}
