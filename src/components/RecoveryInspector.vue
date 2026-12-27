<script setup lang="ts">
import StudyFlyout from './StudyFlyout.vue'
import type { FlightLayout } from '../observer/flightLayout'
import type { SummarySelection } from '../observer/summaryReadings'
import { useShortcutTitle } from '../observer/shortcuts'
import type { ReadingSection } from '../observer/readingSummary'
import { recoverySnapshot } from '../observer/studyInterpretation'
import { useCalculationNotice } from '../observer/calculationNotice'
import { computed, useTemplateRef, watch } from 'vue'
import { LocateFixed, Star, Minus, Plus } from '@lucide/vue'
import type { View } from '../observer/view'
import { minInspectionFov, stepZoom } from '../observer/view'
import type { Terrain } from '../observer/terrain'
import type { FlightInspection } from '../observer/useFlightInspection'
import { type Recovery, type RecoverySlot } from '../observer/useRecovery'
import type { Conditions, Environment } from '../simulation/visibility/environment'
import { starResponse } from '../renderer/perception'
import RecoveryTimeline from './RecoveryTimeline.vue'
import RecoveryControls from './RecoveryControls.vue'
import ConditionsPanel from './ConditionsPanel.vue'

const shortcut = useShortcutTitle()
const flyout = useTemplateRef('flyout')
const tabs = { target: 'Target', gaze: 'Gaze', response: 'Response', readings: 'Data' } as const
const props = defineProps<{
  inspection: FlightInspection
  display: FlightLayout
  selection: SummarySelection
  graphHidden: boolean
  study: Recovery
  view: View
  optics: Environment
  terrain: Terrain
}>()
const ui = props.inspection,
  s = props.study
const { notice, announce, clear } = useCalculationNotice()
watch(
  () => [s.slot, s.requested, s.updating, s.failed, s.history],
  () => {
    if (s.failed) announce(s.notice + '. Retry recovery.', 'now')
    else if (s.updating) announce(s.notice, 'settled')
    else if (s.history)
      announce('Recovery readings updated for observer ' + s.slot + '.', 'settled')
    else clear()
  },
)
const emit = defineEmits<{
  seek: [utcMs: number, play?: boolean]
  switch: [slot: RecoverySlot]
  look: [az: number, alt: number]
  reset: []
}>()
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })
const conditions = defineModel<Conditions>('conditions', { required: true })
const target = computed(() => s.readings?.target)
function readSnapshot(): readonly ReadingSection[] {
  return [recoverySnapshot(s.slot, target.value ?? null, s.state?.deficitMag, s.notice)]
}
defineExpose({
  workspaceKind: 'recovery',
  readSnapshot,
  toggleGraph: () => flyout.value?.toggleGraph(),
  toggleFold: () => flyout.value?.toggleFold(),
})
const diagnostic = computed(() => s.settings.mode === 'diagnostic')
const customOpacity = computed(() => {
  const t = target.value
  if (!t || t.blocked || t.hip) return 0
  const base = t.baselineLimitMag - t.magnitude
  const margin = t.marginMag - (diagnostic.value ? 2 * s.state!.deficitMag : 0)
  return starResponse(base, margin) / (1 + Math.exp(-10 * base))
})
function jump(ms: number, play = false) {
  if (ms > ui.stop) ui.recoveryWindow = ms <= ui.thermal!.endMs + 60000 ? 60 : 600
  emit('seek', ms, play)
}
function mark() {
  s.showTarget = !s.showTarget
}
function resetStudy() {
  emit('reset')
  s.panelOpen = true
  props.display.folded = false
}
</script>
<template>
  <StudyFlyout
    ref="flyout"
    workspace="recovery"
    title="Observer recovery"
    :detail="ui.shower.singular + ' · ' + (ui.current === 'experiment' ? 'Experiment' : 'Thermal')"
    :inspection="ui"
    :selection="selection"
    :display="display"
    :graph-hidden="graphHidden"
    :tab="s.tab"
    :study="s"
    :terrain="terrain"
    @switch="emit('switch', $event)"
  >
    <template #status>
      <span
        class="ui-sr-only"
        aria-live="polite"
        aria-atomic="true"
        data-testid="recovery-notice"
        >{{ notice }}</span
      >
      <div v-if="s.notice" class="recovery-update">
        {{ s.notice }}
        <button v-if="s.failed" class="ui-button" @click="s.retry">Retry recovery</button>
        <button v-if="s.canRevert" class="ui-button" @click="s.revert">Revert observer</button>
      </div>
      <div v-if="s.state && diagnostic && !s.notice" class="recovery-update">
        Diagnostic · 3× displayed loss
      </div>
    </template>
    <template #overlay>
      <svg
        v-if="s.state && s.showGaze && s.ring"
        class="gaze-ring"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-label="Gaze field boundary"
      >
        <path
          :d="s.ring"
          vector-effect="non-scaling-stroke"
          fill="none"
          stroke="#7be6d798"
          stroke-dasharray="5 6"
        />
      </svg>
      <div
        v-if="s.state && s.showGaze && s.gazePoint"
        class="reticle"
        :style="{ left: s.gazePoint.x + '%', top: s.gazePoint.y + '%' }"
        aria-label="Fixed gaze direction"
        role="img"
      ></div>
      <div
        v-if="target && s.targetPoint"
        class="aim-point"
        :style="{ left: s.targetPoint.x + '%', top: s.targetPoint.y + '%' }"
      >
        <i v-if="!target.hip" class="custom-star" :style="{ opacity: customOpacity }"></i>
        <div
          v-if="s.showTarget"
          role="img"
          aria-label="Test star marker"
          class="mark"
          :class="{ below: target.marginMag < 0 }"
        >
          <span :class="{ flip: s.targetPoint.x > 65 }">{{
            target.hip ? 'HIP ' + target.hip : 'Test star'
          }}</span>
        </div>
      </div>
    </template>
    <template #camera>
      <button
        aria-label="Center gaze direction"
        :title="shortcut('Center gaze', 'R')"
        @click="s.centerGaze"
      >
        <LocateFixed />Gaze
      </button>
      <button :aria-pressed="s.showTarget" aria-label="Toggle target marker" @click="mark">
        <Star />Target
      </button>
      <button
        class="ui-icon"
        aria-label="Zoom out in recovery"
        @click="stepZoom(view, 4, minInspectionFov)"
      >
        <Minus />
      </button>
      <span class="ui-number">{{ Number(view.fov.toFixed(1)) }}°</span>
      <button
        class="ui-icon"
        aria-label="Zoom in during recovery"
        @click="stepZoom(view, -4, minInspectionFov)"
      >
        <Plus />
      </button>
    </template>
    <template #tabs>
      <button
        v-for="(title, key) in tabs"
        :key="key"
        :aria-pressed="s.tab === key"
        @click="s.tab = key"
      >
        {{ title }}
      </button>
    </template>
    <template #conditions>
      <ConditionsPanel
        v-model="conditions"
        :optics="optics"
        @back="ui.panel = null"
        @look="(az, alt) => emit('look', az, alt)"
      />
    </template>
    <template #default="{ compact }">
      <RecoveryControls
        :inspection="ui"
        :study="s"
        :view="view"
        :terrain="terrain"
        :compact="compact"
        @reset="resetStudy"
        @seek="jump"
      />
    </template>
    <template #timeline="{ compact, hide }">
      <RecoveryTimeline
        :compact="compact"
        :display="display"
        :inspection="ui"
        :study="s"
        :terrain="terrain"
        v-model:metric="s.metric"
        v-model:playing="playing"
        v-model:rate="rate"
        @hide="hide"
        @seek="jump"
      />
    </template>
  </StudyFlyout>
</template>
<style scoped>
.recovery-update {
  font-size: var(--size-note);
  line-height: 1.35;
  padding: 6px 12px;
  color: var(--carbon-warning);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.gaze-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.reticle,
.aim-point {
  position: absolute;
  pointer-events: none;
}
.reticle {
  transform: translate(-50%, -50%);
  width: 31px;
  height: 31px;
  background:
    linear-gradient(var(--mint), var(--mint)) center top / 1px 7px,
    linear-gradient(var(--mint), var(--mint)) center bottom / 1px 7px,
    linear-gradient(var(--mint), var(--mint)) center left / 7px 1px,
    linear-gradient(var(--mint), var(--mint)) center right / 7px 1px;
  background-repeat: no-repeat;
  opacity: 0.75;
}
.mark {
  position: absolute;
  border: 1px solid #ffc773;
  box-shadow: 0 0 3px #0009;
  border-radius: 50%;
  height: 19px;
  width: 19px;
  transform: translate(-50%, -50%);
}
.mark.below {
  border-style: dashed;
}
.mark span {
  position: absolute;
  left: calc(100% + 10px);
  top: 50%;
  transform: translateY(-50%);
  font-size: var(--size-note);
  white-space: nowrap;
  color: #ffc67f;
  text-shadow: 0 2px 4px #030413;
}
.mark span.flip {
  left: auto;
  right: calc(100% + 10px);
}
.custom-star {
  position: absolute;
  transform: translate(-50%, -50%);
  height: 3px;
  width: 3px;
  background: #fff;
  box-shadow: 0 0 6px #fff;
  border-radius: 50%;
}
.mark span {
  background: var(--label-background);
  border-radius: var(--radius-control);
  padding: 3px 5px;
  color: var(--text);
  font-family: var(--font-mono);
}
@media (forced-colors: active) {
  .reticle {
    forced-color-adjust: none;
    --mint: CanvasText;
    opacity: 1;
    filter: drop-shadow(0 0 1px Canvas);
  }
  .gaze-ring path {
    stroke: CanvasText;
  }
}
</style>
