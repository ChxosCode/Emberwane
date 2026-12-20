<script setup lang="ts">
import EditorHandle from './EditorHandle.vue'
import { useInspectorLayout } from '../observer/useInspectorLayout'
import { useShortcutTitle } from '../observer/shortcuts'
import { enhancementDetail } from '../observer/measurements'
import type { ReadingSection } from '../observer/readingSummary'
import { trainLightStatus, trainSnapshot } from '../observer/studyInterpretation'
import { usePanelFocus } from '../observer/usePanelFocus'
import { computed, useTemplateRef, watch, onMounted } from 'vue'
import { Wind, Scan, Sun, Spline, Crosshair, Plus, Minus } from '@lucide/vue'
import TrainControls from './TrainControls.vue'
import TrainMetrics from './TrainMetrics.vue'
import TrainTimeline from './TrainTimeline.vue'
import ConditionsPanel from './ConditionsPanel.vue'
import type { TrainTab } from '../observer/useTrain'
import type { FlightInspection } from '../observer/useFlightInspection'
import { minInspectionFov, stepZoom, type View } from '../observer/view'
import type { TrainRecord, TrainSample } from '../simulation/trains'
import type { Conditions, Environment } from '../simulation/visibility/environment'
const shortcut = useShortcutTitle()
const root = useTemplateRef('root')
const props = defineProps<{
  inspection: FlightInspection
  record: TrainRecord
  currentTrainSample: () => TrainSample | null
  optics: Environment
  view: View
}>()
const emit = defineEmits<{
  frame: []
  remove: []
  look: [az: number, alt: number]
  seek: [ms: number, play?: boolean]
}>()
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })
const conditions = defineModel<Conditions>('conditions', { required: true })
const ui = props.inspection
const model = computed(() => (ui.current === 'experiment' ? 'Experiment' : 'Thermal'))
const tabs: Record<TrainTab, string> = {
  atmosphere: 'Wind',
  formation: 'Deposits',
  evolution: 'Light',
  measure: 'Data',
}
const panel = useTemplateRef('panel')
const defaultOpen = window.innerWidth >= 960 && window.innerHeight > 600
const open = computed({
  get: () => ui.trainPanelOpen ?? defaultOpen,
  set: (value: boolean) => {
    ui.trainPanelOpen = value
  },
})
onMounted(() => {
  measure()
  if (ui.trainReopen) ui.trainReopen = false
  else emit('frame')
})
const sample = computed(() => ui.trainSample)
const timeline = useTemplateRef('timeline')
function readSnapshot(): readonly ReadingSection[] {
  const current = props.currentTrainSample()
  const matches = current?.entryId === props.record.entryId && current.utcMs === ui.utcMs
  return [
    trainSnapshot(matches ? current : null, timeline.value?.sourceLight(), props.record.partial),
  ]
}
defineExpose({ workspaceKind: 'train', readSnapshot })
// Angular ruler at the optical axis, rounded to a convenient scale.
const ruler = computed(() => {
  const degrees = [10, 5, 2, 1, 0.5, 0.2, 0.1].find((d) => d <= props.view.fov * 0.18) ?? 0.1
  const pixels =
    (ui.viewportHeight * Math.tan((degrees * Math.PI) / 360)) /
    Math.tan((props.view.fov * Math.PI) / 360)
  return { degrees, pixels }
})
const inConditions = computed(() => ui.panel === 'conditions')
const { compact, short, rail, editing, layout, size, resize, deckHeight, measure } =
  useInspectorLayout(
    ui,
    'train',
    root,
    panel,
    () => (inConditions.value ? 'conditions' : open.value ? 'train' : null),
    close,
  )
usePanelFocus(
  panel,
  () => (inConditions.value ? 'conditions' : open.value ? 'train' : null),
  'Train settings',
)
watch(
  () => [ui.trainTab, ui.panel],
  () => panel.value?.scrollTo(0, 0),
)
function close() {
  if (inConditions.value) ui.panel = null
  else open.value = false
}
function choose(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  if (value === 'centroid' || value === 'brightest') ui.trainTarget = value
  ui.follow = value !== 'fixed'
}
</script>
<template>
  <div
    ref="root"
    :class="layout"
    class="train ui-study ui-controls"
    :style="{ '--deck': deckHeight + 'px' }"
  >
    <div class="sky">
      <div v-if="!open && !inConditions" class="reveal">
        <button class="ui-panel" @click="open = true" aria-label="Train settings">
          <Wind />Train settings
        </button>
        <span class="clock ui-number"
          >{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</span
        >
      </div>
      <section
        v-else
        ref="panel"
        tabindex="-1"
        class="train-panel ui-panel ui-drawer study-panel"
        aria-label="Atmospheric experiment"
      >
        <EditorHandle
          :desktop="!compact"
          :class="{ 'study-heading ui-heading': !compact }"
          :title="inConditions ? 'Observing conditions' : 'Train settings'"
          close-label="Close train panel"
          :size="size"
          :rail="rail"
          @resize="resize"
          @close="close"
        >
          <template #heading><Wind /> {{ model }} · {{ ui.shower.name }}</template>
          <template v-if="compact && !inConditions" #context>
            <span class="train-context">{{ model }} · {{ ui.shower.name }}</span>
          </template>
        </EditorHandle>
        <ConditionsPanel
          v-if="inConditions"
          v-model="conditions"
          :optics="optics"
          @back="ui.panel = null"
          @look="(az, alt) => emit('look', az, alt)"
        />
        <template v-else>
          <div class="tabs ui-segments">
            <button
              v-for="(title, key) in tabs"
              :key="key"
              :aria-pressed="ui.trainTab === key"
              @click="ui.trainTab = key"
            >
              {{ title }}
            </button>
          </div>
          <p v-if="record.partial" class="warning">Partial flight · Solution limit reached</p>
          <p v-if="compact" class="meta">
            Illustrative train · Synthetic winds. Chart shows relative source light. Data shows
            received light at your site.
          </p>
          <p v-else class="meta">
            Illustrative train · Synthetic winds. The timeline shows relative source light. Data
            includes distance, atmospheric extinction and terrain.
          </p>
          <div v-if="ui.trainTab === 'measure'">
            <TrainMetrics v-if="sample" :sample="sample" />
            <p class="meta">
              {{ record.count }} deposits · {{ record.branchIds.length }}
              {{ record.branchIds.length === 1 ? 'branch' : 'branches' }} ·
              {{ (record.energyJ / 1000).toPrecision(4) }} kJ dissipated
            </p>
          </div>
          <TrainControls v-else :inspection="ui" :record="record" :compact="compact">
            <button class="ui-danger" @click="emit('remove')">End experiment</button>
          </TrainControls>
        </template>
      </section>
      <div v-if="sample && (ui.trainTab !== 'measure' || !open || inConditions)" class="readout">
        <TrainMetrics :sample="sample" />
      </div>
      <div v-if="!sample?.centroid" class="dark">{{ trainLightStatus(sample) }}</div>
      <div
        class="ruler"
        :style="{ width: ruler.pixels + 'px' }"
        title="Angular scale at the center of the view"
      >
        {{ ruler.degrees }}°
      </div>
      <Teleport to="#more-camera" defer :disabled="!short && !editing">
        <div class="camera ui-panel">
          <button
            aria-label="Fit train"
            :disabled="!sample?.centroid"
            :title="shortcut('Refit the train', 'R')"
            @click="emit('frame')"
          >
            <Scan />Fit<span class="field ui-number">{{ view.fov.toFixed(1) }}°</span>
          </button>
          <button
            v-if="!compact || short || editing"
            class="ui-icon"
            aria-label="Zoom out from train"
            @click="stepZoom(view, 4, minInspectionFov)"
          >
            <Minus />
          </button>
          <button
            v-if="!compact || short || editing"
            class="ui-icon"
            aria-label="Zoom in on train"
            @click="stepZoom(view, -4, minInspectionFov)"
          >
            <Plus />
          </button>
          <label title="Camera target"
            ><Crosshair /><select
              aria-label="Train camera"
              :value="ui.follow ? ui.trainTarget : 'fixed'"
              @change="choose"
            >
              <option value="fixed">Fixed</option>
              <option value="centroid">Centroid</option>
              <option value="brightest">Brightest</option>
            </select></label
          >
          <button aria-label="Original path" :aria-pressed="ui.paths" @click="ui.paths = !ui.paths">
            <Spline />Path
          </button>
          <button
            aria-label="Enhanced"
            :title="enhancementDetail"
            :aria-description="enhancementDetail"
            :aria-pressed="ui.enhanced"
            @click="ui.enhanced = !ui.enhanced"
          >
            <Sun />Enhanced<span v-if="ui.enhanced">· 40×</span>
          </button>
        </div>
      </Teleport>
      <div v-if="playing && rate > 1" class="solo">Selected meteor only</div>
    </div>
    <TrainTimeline
      ref="timeline"
      :compact="compact"
      :editing="editing"
      :inspection="ui"
      :record="record"
      v-model:playing="playing"
      v-model:rate="rate"
      @seek="(ms, play) => emit('seek', ms, play)"
    />
  </div>
</template>
<style scoped>
.study-heading > svg {
  width: 18px;
}
.train-panel :deep(.handle-grip:has(+ .train-context)) {
  flex-basis: auto;
  padding-inline: var(--space-1);
  text-wrap: balance;
}
.train-context {
  color: var(--secondary);
  font-size: var(--size-note);
  text-align: right;
  text-wrap: balance;
  min-width: min-content;
}
.compact-inspector .meta {
  line-height: 1.33;
  margin-block: 6px;
}
.compact-inspector .tabs {
  margin-bottom: 6px;
}
.tabs {
  margin-bottom: var(--space-3);
}
.reveal button {
  padding-inline: var(--space-3);
}
.clock {
  display: none;
  font-size: var(--size-note);
  color: var(--secondary);
}
.clock,
.ruler {
  background-color: var(--label-background);
  border-radius: var(--radius-control);
}
.ruler {
  position: absolute;
  right: 0;
  bottom: var(--space-3);
  padding-bottom: var(--space-1);
  border-bottom: 1px solid currentColor;
  color: var(--secondary);
  text-align: center;
  font-size: var(--size-axis);
}
.ruler::before,
.ruler::after {
  content: '';
  position: absolute;
  bottom: 0;
  height: 5px;
  border-left: 1px solid;
}
.ruler::before {
  left: 0;
}
.ruler::after {
  right: 0;
}
.camera {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
}
.camera label {
  display: inline-flex;
  align-items: center;
  padding-left: var(--space-2);
  gap: 1px;
  border-radius: var(--radius-control);
  border: 1px solid var(--line);
  background: var(--control);
  pointer-events: auto;
}
.camera label svg {
  width: 16px;
  height: 16px;
}
.camera label select {
  background: transparent;
  min-height: calc(var(--control-height) - 2px);
  border: 0;
  padding: 2px;
}
.camera .field {
  font-size: var(--size-note);
  color: var(--secondary);
}
.dark,
.solo {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translateX(-50%);
  text-align: center;
  color: var(--secondary);
  font-size: var(--size-body);
  background: var(--panel);
  border-radius: var(--radius-control);
  padding: var(--space-1) var(--space-2);
}
.solo {
  top: 0;
  font-size: var(--size-note);
}
.meta,
.warning {
  font-size: var(--size-note);
  color: var(--secondary);
  margin: var(--space-2) 0;
}
.warning {
  color: var(--error);
}
@media (max-height: 860px) and (min-width: 761px), (max-height: 600px) {
  .tabs {
    margin-bottom: var(--space-2);
  }
  .train-panel {
    padding-bottom: var(--space-2);
  }
}
@media (max-width: 750px), (max-height: 720px) {
  .ruler {
    display: none;
  }
}
@media (min-width: 581px) and (max-width: 1120px) {
  .train-panel {
    max-height: calc(100% - 56px);
  }
}
@media (max-width: 959px), (max-height: 690px) {
  .readout {
    display: none;
  }
  .solo {
    left: auto;
    right: 0;
    transform: none;
    top: var(--space-1);
  }
}
@media (max-width: 580px) {
  .train .sky {
    top: var(--editor-top);
    bottom: calc(var(--deck) + var(--space-2));
  }
  .clock {
    display: block;
  }
  .reveal {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .solo {
    top: 40px;
  }
  .train-panel {
    left: 50%;
    transform: translateX(-50%);
    width: min(370px, 100%);
    top: auto;
    bottom: 0;
  }
  .train .camera {
    padding: var(--space-1);
    gap: 1px;
  }
  .camera button,
  .camera label,
  .camera label select {
    padding-inline: var(--space-1);
    gap: 3px;
    font-size: var(--size-note);
  }
  .field {
    display: none;
  }
}
@media (max-width: 355px) {
  .camera label svg,
  .camera button svg {
    display: none;
  }
  .clock {
    font-size: var(--size-axis);
  }
}
@media (max-height: 540px) and (min-width: 581px) {
  .camera {
    left: auto;
    right: 0;
    transform: none;
  }
}
@media (max-height: 540px) and (min-width: 760px) {
  .train-panel {
    max-height: 100%;
  }
}
</style>
