<script setup lang="ts">
import { computed } from 'vue'
import { research } from '../exploration/research'
import { modelKeys, useShortcuts } from '../observer/shortcuts'
import { modifiers, stepLabel } from '../observer/timelineSteps'
import { modelLabels } from '../observer/plot'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { Destinations } from '../observer/navigation'

const {
  inspection: ui,
  actions,
  map,
} = defineProps<{
  inspection: FlightInspection
  actions: Destinations
  map: boolean
}>()
const shortcuts = useShortcuts()
const supportsFullscreen = document.fullscreenEnabled
const mode = computed(() => (ui.recoveryMode ? 'recovery' : ui.trainMode ? 'train' : 'flight'))
const step = computed(() =>
  ui.recoveryMode ? ui.recoveryStepMs : ui.trainMode ? ui.trainStepMs : ui.flightStep,
)
const available = computed(() =>
  modelKeys.flatMap((key, index) =>
    ui.solutions.some((s) => s.model === key) && !(key === 'thermal' && ui.thermalUnapplied)
      ? [{ name: modelLabels[key], key: index + 1 }]
      : [],
  ),
)
const peak = computed(() => ui.subject?.light.peak && !ui.activeBlocked)
</script>

<template>
  <label class="preference">
    <input type="checkbox" v-model="shortcuts" aria-describedby="shortcut-description" />
    Single-key shortcuts
  </label>
  <p id="shortcut-description">
    Turn off letter, number and symbol shortcuts for this session. Reloading restores them. Close
    Help before using shortcuts. Focused controls keep their native keys. Hold a step, turn or zoom
    key to repeat it. Toggles act once per press.
  </p>
  <h3 v-if="shortcuts">
    {{
      ui.recoveryMode
        ? 'Recovery'
        : ui.trainMode
          ? 'Train'
          : ui.inspecting
            ? ui.replayOnly
              ? 'Meteor replay'
              : 'Flight'
            : 'Live sky'
    }}
  </h3>
  <dl v-if="shortcuts">
    <template v-if="ui.inspecting">
      <template v-if="ui.recoveryMode">
        <dt>{{ actions.flight.label }} / {{ actions.return.label }}</dt>
        <dd>O / I</dd>
        <dt>Compare observer slots</dt>
        <dd>B</dd>
        <dt>Center gaze / emission peak</dt>
        <dd>R / P</dd>
      </template>
      <template v-else-if="ui.trainMode">
        <dt>Back to flight</dt>
        <dd>D</dd>
        <dt>{{ actions.return.label }}</dt>
        <dd>I</dd>
        <dt>Fit train / emission peak</dt>
        <dd>R / P</dd>
      </template>
      <template v-else-if="ui.replayOnly">
        <dt>Back to observation</dt>
        <dd>I</dd>
        <dt>Frame path</dt>
        <dd>R</dd>
        <dt>Brightest received light</dt>
        <dd>P</dd>
        <dt>Hide or reopen the meteor card</dt>
        <dd>K</dd>
        <dt>Return to observation and find</dt>
        <dd>N</dd>
      </template>
      <template v-else>
        <template v-if="available.length">
          <dt>{{ available.map((m) => m.name).join(' / ') }}</dt>
          <dd>{{ available.map((m) => m.key).join(' / ') }}</dd>
        </template>
        <template v-if="ui.canCompare || peak">
          <dt>
            {{
              [ui.canCompare && 'Compare', peak && 'Jump to emission peak']
                .filter(Boolean)
                .join(' / ')
            }}
          </dt>
          <dd>{{ [ui.canCompare && 'C', peak && 'P'].filter(Boolean).join(' / ') }}</dd>
        </template>
        <dt>{{ actions.return.label }}</dt>
        <dd>I</dd>
        <dt>Frame flight</dt>
        <dd>R</dd>
        <dt>Inspect emission and color</dt>
        <dd>E</dd>
        <dt>Appearance / switch A and B</dt>
        <dd>A / B</dd>
        <template v-if="!ui.thermalReason">
          <dt>{{ ui.canStudy ? 'Study recovery' : 'Open After flight for Recovery' }}</dt>
          <dd>O</dd>
          <dt>
            {{ ui.canStudy && ui.trainEnabled ? 'Resume train' : 'Toggle After flight for Train' }}
          </dt>
          <dd>D</dd>
        </template>
      </template>
      <template v-if="!ui.replayOnly">
        <dt>Show or hide the graph</dt>
        <dd>G</dd>
        <dt>Fold or reopen the editor</dt>
        <dd>K</dd>
      </template>
      <dt>Step {{ stepLabel(step) }}</dt>
      <dd>J / L</dd>
      <dt>Step {{ stepLabel(modifiers[mode].alt) }}</dt>
      <dd>Alt + J / L</dd>
      <dt>Step {{ stepLabel(modifiers[mode].shift) }}</dt>
      <dd>Shift + J / L</dd>
    </template>
    <template v-else>
      <dt>Observation settings · More → Settings</dt>
      <dd>M</dd>
      <template v-if="map">
        <dt>Find objects, places, showers and controls</dt>
        <dd>N</dd>
        <dt>Daylight timeline</dt>
        <dd>T</dd>
        <template v-if="research"
          ><dt>Entry markers</dt>
          <dd>G</dd></template
        >
        <dt v-if="research">
          {{ ui.authored.events.length ? 'Meteor' : ui.shower.singular }} flights
        </dt>
        <dt v-else>Show meteors</dt>
        <dd>V</dd>
        <template v-if="ui.flightsEnabled"
          ><dt>{{ research ? 'Inspect' : 'Replay' }} last meteor in view</dt>
          <dd>I</dd></template
        >
      </template>
      <dt>Reset view</dt>
      <dd>R</dd>
      <dt>Back or forward 10 s</dt>
      <dd>J / L</dd>
    </template>
    <template v-if="map && ui.flightsEnabled && !ui.recoveryMode && (ui.inspecting || research)"
      ><dt>{{ ui.replayOnly ? 'Path' : 'Flight paths' }}</dt>
      <dd>{{ ui.inspecting ? 'T' : 'Shift + T' }}</dd></template
    >
  </dl>
  <template v-if="research && shortcuts && !ui.inspecting && map">
    <h3>Scenario and opening editors</h3>
    <dl>
      <dt>In dialogs · Fold or reopen the editor</dt>
      <dd>K</dd>
      <dt>Linked Strip · Attach or detach</dt>
      <dd>A</dd>
      <dt>Linked Strip · Show or hide</dt>
      <dd>T</dd>
    </dl>
  </template>
  <h3>Shared controls</h3>
  <dl>
    <template v-if="shortcuts">
      <dt>Open Help</dt>
      <dd>?</dd>
      <dt>Current view snapshot</dt>
      <dd>S</dd>
      <dt>Hide or show controls</dt>
      <dd>H</dd>
      <template v-if="supportsFullscreen"
        ><dt>Fullscreen</dt>
        <dd>F</dd></template
      >
    </template>
    <dt>Dismiss the current layer or go back</dt>
    <dd>Escape</dd>
    <dt>Look around</dt>
    <dd>Drag or arrows</dd>
    <dt>Camera zoom</dt>
    <dd>Scroll or pinch<span v-if="shortcuts">, − / +</span></dd>
    <template v-if="!ui.inspecting || !ui.activeBlocked"
      ><dt>Play or pause</dt>
      <dd>Space</dd></template
    >
  </dl>
  <p v-if="ui.inspecting && ui.replayOnly">
    With the brightness curve focused, arrow keys move the cursor by one millisecond. Home and End
    jump to the ends of the curve.
  </p>
  <template v-else-if="ui.inspecting && mode === 'flight'">
    <p v-if="shortcuts">
      Model numbers appear when a solution is available. A calculated experiment uses 4. Train and
      Recovery require a Thermal solution or trial.
    </p>
    <h3>When the Flight graph has focus</h3>
    <dl>
      <dt>Step 1 ms</dt>
      <dd>Arrow keys</dd>
      <dt>Step 10 ms</dt>
      <dd>Shift + arrows</dd>
      <dt>Forward / back 100 ms</dt>
      <dd>Page Up / Down</dd>
      <dt>Start / end of plotted window</dt>
      <dd>Home / End</dd>
      <template v-if="shortcuts"
        ><dt>Zoom graph</dt>
        <dd>+ / −</dd></template
      >
    </dl>
  </template>
  <p v-else-if="ui.inspecting">
    When the timeline has focus, the left and right arrows move the cursor instead of turning the
    camera.
  </p>
</template>

<style scoped>
.preference {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--target);
  cursor: pointer;
  font-weight: 550;
}
.preference input {
  margin: 0;
  width: 20px;
  height: 20px;
  accent-color: var(--action);
}
dl {
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2);
  margin: var(--space-3) 0;
  line-height: 1.4;
}
p {
  margin: var(--space-1) 0;
  font-size: var(--size-note);
}
h3 {
  margin: var(--space-4) 0 var(--space-2);
  font-size: var(--size-section);
}
@media (max-width: 425px) {
  dl {
    font-size: var(--size-note);
  }
  dd {
    max-width: 34vw;
  }
}
</style>
