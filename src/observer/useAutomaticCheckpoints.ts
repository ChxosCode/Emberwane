import { computed, onBeforeUnmount, onMounted, provide, watch } from 'vue'
import { createAutomaticCheckpoints } from './automaticCheckpoints'
import { watchCheckpointEdits } from './checkpointSignals'
import type { useObserver } from './useObserver'
import { draftActivity } from './workspaceDrafts'
import { previousAtStartup, previousSessionOwner } from './previousSession'

/** Observe deliberate controls. Neither the frame clock nor the camera used
 * by Follow, the rotating sky or scientific plots drives a periodic save. */
export function useAutomaticCheckpoints(
  app: ReturnType<typeof useObserver>,
  surface: () => unknown,
  ordinary = false,
) {
  const checkpoints = createAutomaticCheckpoints(
    app.links,
    app.captureWorkspace,
    undefined,
    ordinary ? previousAtStartup() : undefined,
  )
  const available = () =>
    !!app.snapshot.value &&
    app.ready.value &&
    app.activation.value === 'idle' &&
    (app.exampleStatus.value === 'idle' || app.exampleStatus.value === 'ready')
  const progress = () => {
    if (available()) checkpoints.mark('progress')
  }
  const position = () => {
    if (
      ordinary &&
      available() &&
      !app.inspection.inspecting &&
      checkpoints.owner(app.links.current.value) === previousSessionOwner
    )
      checkpoints.mark('position')
  }
  // Navigation revisions also invalidate asynchronous searches and cancel
  // dialogs. Only an actual change of view, rate or visitor-directed travel
  // starts a personal session. A new installation supplies its own baseline.
  const framing = computed(() =>
    !ordinary || app.inspection.inspecting || app.activation.value !== 'idle' || !app.ready.value
      ? null
      : [
          app.observationRevision.value,
          app.view.azimuth,
          app.view.altitude,
          app.view.fov,
          app.rate.value,
        ],
  )
  let prior = framing.value
  function flushPosition() {
    const next = framing.value
    if (next && prior && next[0] === prior[0] && next.some((value, i) => value !== prior?.[i]))
      position()
    prior = next
  }
  if (ordinary) watch(framing, flushPosition, { flush: 'post' })
  const edits = watchCheckpointEdits(app, () => checkpoints.mark('edit'), progress)
  provide(draftActivity, (editing) => {
    if (available()) checkpoints.mark(editing ? 'draft' : 'progress')
  })

  app.onCheckpointBoundary({
    unprotected() {
      const origin = app.links.origin()?.link
      return (
        checkpoints.unprotected(app.links.current.value, 'applied') ||
        (!!origin && checkpoints.unprotected(origin, 'applied'))
      )
    },
    depart() {
      flushPosition()
      edits.flush()
      checkpoints.depart()
    },
    position,
    configured(custom) {
      if (custom) checkpoints.mark('edit')
      else {
        position()
        progress()
      }
    },
  })
  watch(app.links.current, checkpoints.selected, { flush: 'sync' })
  watch(
    [app.rate, () => app.inspection.navigationRevision, surface],
    () => {
      // Arming placement cancels pending navigation but leaves the real
      // observation untouched. Only confirmation publishes a weather edit.
      if (!app.clouds.aim) progress()
    },
    { flush: 'post' },
  )

  // An inspection mounts asynchronously. Once its editor has taken ownership
  // of the draft fields, flush the new destination and its parked return points.
  function flush() {
    flushPosition()
    edits.flush()
    if (available()) void checkpoints.flush()
  }
  watch(
    app.playing,
    (playing) => {
      if (!playing) flush()
    },
    { flush: 'post' },
  )
  watch(
    () =>
      [
        app.inspection.inspecting,
        app.inspection.trainMode,
        app.inspection.recoveryMode,
        app.inspection.selected?.id,
      ] as const,
    flush,
    { flush: 'post' },
  )
  watch(
    [
      () => app.graphics.value.stage,
      app.activation,
      app.exampleStatus,
      () => app.scenery.pending,
      // A canceled or failed load never changes clouds.saved. Capture can
      // also report the interruption after the load has already settled.
      () => app.clouds.pending,
      checkpoints.issue,
      surface,
    ],
    () => {
      const issue = checkpoints.issue.value
      if ((issue === 'transition' || issue === 'not-ready') && !app.clouds.pending) progress()
    },
    { flush: 'post' },
  )

  let hidden = false
  function hide() {
    if (hidden) return
    hidden = true
    flush()
  }
  function show() {
    hidden = false
  }
  function visibility() {
    if (document.hidden) hide()
    else show()
  }
  onMounted(() => {
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pagehide', hide)
    window.removeEventListener('pageshow', show)
    edits.stop()
    checkpoints.close()
  })
  return checkpoints
}
