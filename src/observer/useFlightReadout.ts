import { onBeforeUnmount, watch, type Ref } from 'vue'
import { clearsReadout } from './flightReadout'
import type { FlightInspection } from './useFlightInspection'

/** Only the overlay is repositioned. It never changes the measured viewport,
 * so an alternate layout cannot change the projected path used to select it. */
export function useFlightReadout(
  ui: FlightInspection,
  facts: Readonly<Ref<HTMLElement | null>>,
  playing: Readonly<Ref<boolean>>,
  notice: () => boolean,
) {
  let settle: number | undefined
  const pointers = new Set<number>()

  function arrange() {
    const panel = facts.value
    const area = panel?.parentElement
    const root = area?.parentElement
    if (!panel || !area || !root) return
    delete panel.dataset.readout
    if (
      !panel.clientWidth ||
      notice() ||
      root.querySelector('.calculation-panel') ||
      panel.querySelector('.scope, .landscape-switch, .caution')
    )
      return

    const room = area.getBoundingClientRect()
    const canvas = root.getBoundingClientRect()
    if (canvas.width > canvas.height) {
      // The short layout hides the whole dl. Try just the received row, but
      // leave room for longer phase labels and the complete reference result.
      if (canvas.height > 380 || room.height < 80 || room.width < 480) return
      panel.dataset.readout = 'magnitude'
      const camera = area.querySelector('.sky-actions')?.getBoundingClientRect()
      const bottom = camera?.height ? camera.top : room.bottom
      // The translucent backdrop extends beyond the panel. Test the content
      // boxes, not scrollWidth on the decorated panel itself.
      if (
        panel.getBoundingClientRect().bottom + 4 > bottom ||
        Array.from(panel.children).some((el) => el.scrollWidth > panel.clientWidth)
      )
        delete panel.dataset.readout
      return
    }
    if (
      !ui.paths ||
      ui.compare ||
      !ui.active ||
      ui.current !== ui.skyModel ||
      ui.activeBlocked ||
      room.width < 354 ||
      room.height < 320 ||
      canvas.width > 760
    )
      return
    // Measure the real type and the final peak label after layout. A long
    // location or a wrapped result can disqualify the strip at the same width.
    panel.dataset.readout = 'strip'
    const strip = panel.getBoundingClientRect()
    const mark = root.querySelector('.peak-guide')?.getBoundingClientRect()
    const clear = clearsReadout(
      ui.guides[0],
      ui.active.entry.id,
      canvas.height,
      strip.top - canvas.top,
      mark ? mark.bottom - canvas.top : 0,
    )
    const camera = area.querySelector('.sky-actions')?.getBoundingClientRect()
    const entries = area.querySelector('.neighbors')?.getBoundingClientRect()
    if (
      !clear ||
      panel.scrollWidth > panel.clientWidth ||
      !camera ||
      !entries ||
      camera.right + 4 > entries.left ||
      Math.min(camera.top, entries.top) < strip.bottom + 8
    )
      delete panel.dataset.readout
  }

  function schedule() {
    clearTimeout(settle)
    if (
      playing.value ||
      ui.follow ||
      pointers.size ||
      !facts.value ||
      window.innerWidth > 760 ||
      window.innerHeight < window.innerWidth
    )
      return
    // Coalesce camera easing, wheel zoom and repeated keys. Do not read layout
    // on a playback frame or move the measurements while following the head.
    settle = window.setTimeout(arrange, 110)
  }
  function hold(event: PointerEvent) {
    if (!(event.target instanceof Element) || !event.target.closest('canvas, .flight-plot')) return
    clearTimeout(settle)
    pointers.add(event.pointerId)
  }
  function release(event: PointerEvent) {
    if (pointers.delete(event.pointerId)) schedule()
  }
  function reset() {
    pointers.clear()
    schedule()
  }

  function resetLayout() {
    const panel = facts.value
    if (!panel) return
    // Landscape brightness depends on text height only. Portrait guides
    // belong to the previous projection until the next successful draw.
    if (window.innerWidth > window.innerHeight) arrange()
    else {
      delete panel.dataset.readout
      schedule()
    }
  }
  watch(
    [facts, () => ui.preview, () => ui.active, () => ui.compare, () => ui.paths, notice],
    resetLayout,
    { flush: 'post' },
  )
  watch(
    () => ui.calculationPhase,
    () => {
      if (window.innerHeight <= 380) arrange()
      else schedule()
    },
    { flush: 'post' },
  )
  watch([playing, () => ui.guides, () => ui.follow], schedule, { flush: 'post' })
  window.addEventListener('pointerdown', hold, true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  window.addEventListener('lostpointercapture', release, true)
  window.addEventListener('blur', reset)
  onBeforeUnmount(() => {
    clearTimeout(settle)
    window.removeEventListener('pointerdown', hold, true)
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', release, true)
    window.removeEventListener('lostpointercapture', release, true)
    window.removeEventListener('blur', reset)
  })
}
