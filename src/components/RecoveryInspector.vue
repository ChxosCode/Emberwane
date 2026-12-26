<script setup lang="ts">
import EditorHandle from './EditorHandle.vue'
import { useInspectorLayout } from '../observer/useInspectorLayout'
import { useShortcutTitle } from '../observer/shortcuts'
import PanelClose from './PanelClose.vue'
import { decimal } from '../observer/measurements'
import type { ReadingSection } from '../observer/readingSummary'
import { recoverySnapshot } from '../observer/studyInterpretation'
import { useCalculationNotice } from '../observer/calculationNotice'
import { computed, useTemplateRef, watch } from 'vue'
import { Eye, LocateFixed, Star, Minus, Plus } from '@lucide/vue'
import type { View } from '../observer/view'
import { minInspectionFov, stepZoom } from '../observer/view'
import type { Terrain } from '../observer/terrain'
import type { FlightInspection } from '../observer/useFlightInspection'
import { type Recovery, type RecoverySlot } from '../observer/useRecovery'
import { eyeValue, signed } from '../observer/recoveryPlot'
import { usePanelFocus } from '../observer/usePanelFocus'
import type { Conditions, Environment } from '../simulation/visibility/environment'
import { starResponse } from '../renderer/perception'
import RecoveryTimeline from './RecoveryTimeline.vue'
import RecoveryControls from './RecoveryControls.vue'
import RecoveryReadings from './RecoveryReadings.vue'
import ConditionsPanel from './ConditionsPanel.vue'

const shortcut = useShortcutTitle()
const root = useTemplateRef('root')
const props = defineProps<{
  inspection: FlightInspection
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
const panel = useTemplateRef('panel')
const defaultOpen = window.innerWidth >= 960 && window.innerHeight > 600
const open = computed({
  get: () => s.panelOpen ?? defaultOpen,
  set: (value: boolean) => {
    s.panelOpen = value
  },
})
const observerLauncher = computed(() => 'Observer ' + s.slot + ' settings')
const context = computed(() => ui.panel === 'conditions')
const { compact, short, rail, editing, layout, size, resize, deckHeight } = useInspectorLayout(
  ui,
  'recovery',
  root,
  panel,
  () => (context.value ? 'conditions' : open.value ? 'observer' : null),
  close,
)
usePanelFocus(
  panel,
  () => (context.value ? 'conditions' : open.value ? 'observer' : null),
  () => observerLauncher.value,
)
const target = computed(() => s.readings?.target)
function readSnapshot(): readonly ReadingSection[] {
  return [recoverySnapshot(s.slot, target.value ?? null, s.state?.deficitMag, s.notice)]
}
defineExpose({ workspaceKind: 'recovery', readSnapshot })
const diagnostic = computed(() => s.settings.mode === 'diagnostic')
const compactLoss = computed(() => {
  const loss = s.state?.deficitMag ?? 0
  return loss > 0 && loss < 0.001 ? '<0.001' : eyeValue(loss)
})
const customOpacity = computed(() => {
  const t = target.value
  if (!t || t.blocked || t.hip) return 0
  const base = t.baselineLimitMag - t.magnitude
  const margin = t.marginMag - (diagnostic.value ? 2 * s.state!.deficitMag : 0)
  return starResponse(base, margin) / (1 + Math.exp(-10 * base))
})
function close() {
  if (context.value) ui.panel = null
  else open.value = false
}
function jump(ms: number, play = false) {
  if (ms > ui.stop) ui.recoveryWindow = ms <= ui.thermal!.endMs + 60000 ? 60 : 600
  emit('seek', ms, play)
}
function mark() {
  s.showTarget = !s.showTarget
}
function resetStudy() {
  emit('reset')
  open.value = true
  panel.value?.focus()
  panel.value?.scrollTo(0, 0)
}
watch(
  () => [s.tab, ui.panel],
  () => panel.value?.scrollTo(0, 0),
  { flush: 'post' },
)
</script>
<template>
  <span class="ui-sr-only" aria-live="polite" aria-atomic="true" data-testid="recovery-notice">{{
    notice
  }}</span>
  <div v-if="s.notice" class="recovery-update ui-panel">
    {{ s.notice }}
    <button v-if="s.failed" class="ui-button" @click="s.retry">Retry recovery</button>
    <button v-if="s.canRevert" class="ui-button" @click="s.revert">Revert observer</button>
  </div>
  <div
    ref="root"
    :class="layout"
    class="recovery ui-study ui-controls"
    :style="{ '--deck': deckHeight + 'px' }"
  >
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
    <!-- Switching observers can clear the applied history for several frames.
         Keep the switch and launcher mounted so focus survives the update. -->
    <div class="sky">
      <button
        v-if="!open && !context"
        class="reveal ui-panel"
        :aria-label="observerLauncher"
        @click="open = true"
      >
        <Eye />Observer {{ s.slot }}
      </button>
      <section
        v-else
        ref="panel"
        tabindex="-1"
        class="observer-panel ui-panel ui-drawer study-panel"
        aria-label="Observer settings panel"
      >
        <EditorHandle
          v-if="compact || !context"
          :class="{ 'slots study-heading': !compact }"
          :desktop="!compact"
          :title="context ? 'Observing conditions' : 'Observer settings'"
          :grip-title="
            context
              ? 'Observing conditions'
              : size === 'collapsed'
                ? 'Observer ' + s.slot
                : 'Observer'
          "
          close-label="Close observer panel"
          :size="size"
          :rail="rail"
          @resize="resize"
          @close="close"
        >
          <template #heading>
            <strong class="ui-heading"><Eye />Observer</strong>
          </template>
          <template #context>
            <div
              v-if="!context"
              class="observer-switch ui-segments"
              role="group"
              aria-label="Observer comparison"
            >
              <button
                v-for="key in ['A', 'B'] as const"
                :key="key"
                :aria-label="'Observer ' + key"
                :aria-pressed="s.slot === key"
                @click="emit('switch', key)"
              >
                {{ key }}
              </button>
            </div>
          </template>
        </EditorHandle>
        <template v-if="context">
          <PanelClose
            v-if="!compact"
            label="Close observer panel"
            class="panel-close"
            @click="close"
          />
          <ConditionsPanel
            v-model="conditions"
            :optics="optics"
            @back="close"
            @look="(a, b) => emit('look', a, b)"
          />
        </template>
        <RecoveryControls
          v-else-if="s.state && s.readings"
          :inspection="ui"
          :study="s"
          :view="view"
          :terrain="terrain"
          :compact="compact"
          @reset="resetStudy"
          @seek="jump"
        />
      </section>
      <div v-if="s.state && s.readings" class="readout">
        <RecoveryReadings :study="s" />
      </div>
      <div class="compact" v-if="s.state && s.readings && !open && !context">
        <span>Illustrative · Fixed gaze</span>
        <span class="loss">{{ s.settings.mode }} · {{ compactLoss }} mag loss</span>
        <span
          >{{ optics.clouds ? '≈ ' : '' }}{{ decimal(s.readings.visibleCount) }} stars above
          limit</span
        >
        <span v-if="diagnostic" class="gain">3× displayed loss</span>
      </div>
      <div v-if="s.state && diagnostic && !s.notice" class="notice">
        Diagnostic · 3× displayed loss
      </div>
      <div class="view-tools" :inert="editing">
        <div class="summary" v-if="target">
          <span class="id"
            >{{ target.hip ? 'HIP ' + target.hip : 'Test star' }} · V
            {{ decimal(target.magnitude, 2, true) }}</span
          >
          <span data-testid="eye-margin" :class="{ low: target.marginMag < 0 }">{{
            target.blocked ? 'Blocked' : signed(target.marginMag) + ' mag margin'
          }}</span>
        </div>
        <Teleport to="#more-camera" defer :disabled="!short && !editing"
          ><div class="camera ui-panel">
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
            </button></div
        ></Teleport>
      </div>
    </div>
    <RecoveryTimeline
      :compact="compact"
      :editing="editing"
      :inspection="ui"
      :study="s"
      :terrain="terrain"
      v-model:metric="s.metric"
      v-model:playing="playing"
      v-model:rate="rate"
      @seek="jump"
    />
  </div>
</template>
<style scoped>
.recovery-update {
  position: absolute;
  top: calc(var(--top) + var(--icon-size) + var(--space-3));
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: 92vw;
  padding: var(--space-2) var(--space-3);
  font-size: var(--size-note);
  color: var(--action-hover);
  z-index: 3;
  pointer-events: none;
}
.recovery-update button {
  pointer-events: auto;
}
.panel-close {
  margin-left: auto;
  display: flex;
}
.slots {
  margin-bottom: var(--space-2);
}
.slots strong {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.slots svg {
  width: 18px;
  height: 18px;
}
.observer-switch {
  width: 96px;
  margin-left: var(--space-2);
}
.editor-handle .observer-switch {
  flex: none;
  width: calc(2 * var(--target) + var(--space-3));
  margin-left: 0;
  padding-block: 2px;
}
.compact-inspector:not(.side-editor) .editor-handle:has(.observer-switch) {
  padding-top: 6px;
}
.compact {
  position: absolute;
  right: 0;
  top: 0;
  text-align: right;
  color: var(--secondary);
  font-size: var(--size-note);
  display: grid;
  gap: 2px;
  text-shadow: 0 1px 4px #000;
  max-width: calc(100% - 126px);
}
.compact .loss::first-letter {
  text-transform: uppercase;
}
.compact .gain {
  color: var(--action-hover);
}
.notice {
  position: absolute;
  top: 2%;
  left: 50%;
  transform: translateX(-50%);
  color: var(--action-hover);
  background: var(--panel);
  border-radius: var(--radius-control);
  padding: var(--space-1) var(--space-2);
  font-size: var(--size-note);
  white-space: nowrap;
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
.view-tools {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  display: grid;
  gap: var(--space-2);
  justify-items: center;
  white-space: nowrap;
}
.summary {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  font-size: var(--size-note);
  color: var(--mint);
  text-shadow: 0 2px 5px #000;
}
.summary .id {
  color: var(--text);
}
.summary .low {
  color: var(--action-hover);
}
.compact,
.summary,
.mark span {
  background-color: var(--label-background);
  border-radius: var(--radius-control);
}
.camera span {
  min-width: 42px;
  font-size: var(--size-note);
  text-align: center;
}
@media (min-width: 960px) and (min-height: 715px) {
  .compact {
    display: none;
  }
}
@media (max-width: 959px), (max-height: 714px) {
  .compact + .notice,
  .readout {
    display: none;
  }
}
@media (max-width: 1080px) and (min-width: 721px) {
  .observer-panel {
    max-height: calc(100% - 80px);
  }
}
@media (max-width: 720px) {
  .observer-panel {
    top: auto;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: min(360px, 100%);
  }
  .notice {
    top: 48px;
  }
  .recovery .sky {
    top: var(--editor-top);
    bottom: calc(var(--deck) + var(--space-2));
  }
}
@media (max-width: 420px) {
  .camera button:not(.ui-icon) {
    padding-inline: var(--space-1);
  }
  .compact {
    font-size: var(--size-axis);
  }
}
@media (max-height: 520px) {
  .view-tools {
    left: auto;
    right: 0;
    transform: none;
  }
  .observer-panel {
    max-height: 100%;
  }
  .notice {
    display: none;
  }
}
/* The target name and loss also appear in the selected observer's study.
   Keep the launcher and timeline clear when the magnified sky is shallow. */
@media (max-width: 600px) and (max-height: 360px) {
  .recovery .compact,
  .mark span {
    display: none;
  }
}
@media (max-width: 559px) and (max-height: 300px) {
  .recovery .summary {
    display: none;
  }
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
