import { computed, watch } from 'vue'
import { experimentInputs } from './flightCapture'
import type { useObserver } from './useObserver'
import { sameSettings } from './workProtection'

type Observer = Pick<
  ReturnType<typeof useObserver>,
  | 'activation'
  | 'travel'
  | 'authored'
  | 'auroraUI'
  | 'clouds'
  | 'allSky'
  | 'conditions'
  | 'entriesEnabled'
  | 'exampleStatus'
  | 'inspection'
  | 'minimumMg'
  | 'nav'
  | 'observationRevision'
  | 'ready'
  | 'recovery'
  | 'scenery'
  | 'seed'
  | 'snapshot'
  | 'stars'
>

// Subscribe to the immutable editor inputs themselves. Reading the working
// snapshot, projected targets, camera or clock here would follow live playback.
function controls(app: Observer) {
  const { inspection: ui, stars, scenery, recovery, nav } = app
  const status = app.exampleStatus.value
  if (
    !app.ready.value ||
    app.activation.value !== 'idle' ||
    status === 'loading' ||
    status === 'failed'
  )
    return null
  return {
    revision: app.observationRevision.value,
    authored: app.authored?.value,
    entry: ui.inspecting ? ui.selected?.id : null,
    // Re-selecting the same crossing installs a fresh original body. A
    // numerical reply or a trial edit leaves that immutable object in place.
    original: ui.originalTrial,
    train: ui.trainMode,
    recovery: ui.recoveryMode,
    edits: {
      seed: app.seed.value,
      meteorControls: ui.observationShower?.meteorControls,
      aurora: app.auroraUI?.saved,
      clouds: app.clouds?.saved,
      // Moving between natural populations selects their own mass floors.
      // Only a deliberate change to the cut is an edit.
      minimumMg:
        app.travel.natural && app.minimumMg.value === ui.observationShower.defaults.minimumMg
          ? 'natural'
          : app.minimumMg.value,
      model: ui.skyModel,
      profile: ui.profile,
      structure: ui.structure,
      conditions: app.conditions.value,
      landscape: scenery.id,
      grassMotion: scenery.grassMotionIntent,
      appearance: stars.appearance,
      milkyWay: stars.milkyWay,
      planets: stars.planets,
      twinkling: stars.twinklingIntent,
      entries: app.entriesEnabled.value,
      flights: ui.flightsEnabled,
      spectral: ui.skySpectral,
      optics: ui.skyOptics,
      display: ui.inspecting ? null : [ui.enhanced, ui.paths],
      experiment: ui.inspecting ? experimentInputs(ui) : null,
      train: ui.inspecting ? ui.trainSettings : null,
      observers: ui.recoveryMode ? recovery.inputs() : null,
    },
    progress: {
      allSky: app.allSky.value,
      selected: ui.selected?.id,
      celestial: nav.save(),
      guides: { ...nav.guides },
      flight: ui.inspecting && {
        model: ui.current,
        previous: ui.successfulInputs(),
        step: ui.flightStep,
        compare: ui.compare,
        paths: ui.paths,
        enhanced: ui.enhanced,
        follow: ui.follow,
        loop: ui.loop,
        tracking: ui.tracking,
        components: ui.showComponents,
        component: ui.componentId,
        panel: ui.panel,
        slot: ui.appearanceSlot,
        tab: ui.appearanceTab,
        emission: ui.emissionTab,
        illumination: ui.illuminationTab,
        graphProbe: ui.graphProbe,
        flash: ui.flashMetric,
        element: ui.elementMetric,
      },
      train: ui.trainMode && [ui.trainTab, ui.trainTarget, ui.trainZoom, ui.trainPanelOpen],
      recovery: ui.recoveryMode && [
        recovery.slot,
        recovery.metric,
        recovery.tab,
        recovery.panelOpen,
        ui.recoveryWindow,
        recovery.updating,
        recovery.failed,
      ],
    },
  }
}

/** Only onEdit can start a new checkpoint. Navigation and solver completions
 * can advance an existing one. Installation always establishes a new baseline. */
export function watchCheckpointEdits(app: Observer, onEdit: () => void, onProgress: () => void) {
  const current = computed(() => controls(app))
  let previous = current.value
  function flush() {
    const last = previous
    const next = current.value
    previous = next
    if (!last || !next || next === last || next.revision !== last.revision || !app.snapshot.value)
      return
    // Inspecting another meteor, returning to the map and entering a study
    // all install defaults or parked inputs. They aren't edits to those values.
    if (next.authored !== last.authored) onEdit()
    else if (
      next.entry !== last.entry ||
      next.original !== last.original ||
      next.train !== last.train ||
      next.recovery !== last.recovery
    )
      onProgress()
    else if (!sameSettings(next.edits, last.edits)) onEdit()
    else if (!sameSettings(next.progress, last.progress)) onProgress()
  }
  // A single interaction can change many controls. Page hiding can also run
  // before Vue's queued post-render job, so allow the host to drain it once.
  const stop = watch(current, flush, { flush: 'post' })
  return { flush, stop }
}
