<script setup lang="ts">
import StudyFlyout from './StudyFlyout.vue'
import type { FlightLayout } from '../observer/flightLayout'
import type { SummarySelection } from '../observer/summaryReadings'
import { useShortcutTitle } from '../observer/shortcuts'
import { enhancementDetail } from '../observer/measurements'
import type { ReadingSection } from '../observer/readingSummary'
import { trainLightStatus, trainSnapshot } from '../observer/studyInterpretation'
import { computed, useTemplateRef, onMounted } from 'vue'
import { Scan, Sun, Spline, Crosshair, Plus, Minus } from '@lucide/vue'
import { provideTrainWind } from '../observer/trainWind'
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
const flyout = useTemplateRef('flyout')
const props = defineProps<{
  inspection: FlightInspection
  display: FlightLayout
  selection: SummarySelection
  clouds: string
  graphHidden: boolean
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
provideTrainWind()
const model = computed(() => (ui.current === 'experiment' ? 'Experiment' : 'Thermal'))
const tabs: Record<TrainTab, string> = {
  atmosphere: 'Wind',
  formation: 'Deposits',
  evolution: 'Light',
  measure: 'Data',
}
onMounted(() => {
  flyout.value?.measure()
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
defineExpose({
  workspaceKind: 'train',
  readSnapshot,
  toggleGraph: () => flyout.value?.toggleGraph(),
  toggleFold: () => flyout.value?.toggleFold(),
})
// Angular ruler at the optical axis, rounded to a convenient scale.
const ruler = computed(() => {
  const degrees = [10, 5, 2, 1, 0.5, 0.2, 0.1].find((d) => d <= props.view.fov * 0.18) ?? 0.1
  const pixels =
    (ui.viewportHeight * Math.tan((degrees * Math.PI) / 360)) /
    Math.tan((props.view.fov * Math.PI) / 360)
  return { degrees, pixels }
})
function choose(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  if (value === 'centroid' || value === 'brightest') ui.trainTarget = value
  ui.follow = value !== 'fixed'
}
</script>
<template>
  <StudyFlyout
    ref="flyout"
    workspace="train"
    title="Persistent train"
    :detail="model"
    :inspection="ui"
    :selection="selection"
    :display="display"
    :graph-hidden="graphHidden"
    :tab="ui.trainTab"
  >
    <template #camera>
      <button
        aria-label="Fit train"
        :disabled="!sample?.centroid"
        :title="shortcut('Refit the train', 'R')"
        @click="emit('frame')"
      >
        <Scan /><span>Fit</span><span class="field ui-number">{{ view.fov.toFixed(1) }}°</span>
      </button>
      <button
        class="ui-icon"
        aria-label="Zoom out from train"
        @click="stepZoom(view, 4, minInspectionFov)"
      >
        <Minus />
      </button>
      <button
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
        <Spline /><span>Path</span>
      </button>
      <button
        aria-label="Enhanced"
        :title="enhancementDetail"
        :aria-description="enhancementDetail"
        :aria-pressed="ui.enhanced"
        @click="ui.enhanced = !ui.enhanced"
      >
        <Sun /><span>Enhanced</span><small v-if="ui.enhanced">40×</small>
      </button>
    </template>
    <template #overlay>
      <div v-if="!sample?.centroid" class="study-note">{{ trainLightStatus(sample) }}</div>
      <div v-else-if="playing && rate > 1" class="study-note">Selected meteor only</div>
      <div
        class="ruler"
        :style="{ width: ruler.pixels + 'px' }"
        title="Angular scale at the center of the view"
      >
        {{ ruler.degrees }}°
      </div>
    </template>
    <template #tabs>
      <button
        v-for="(title, key) in tabs"
        :key="key"
        :aria-pressed="ui.trainTab === key"
        @click="ui.trainTab = key"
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
      <p v-if="record.partial" class="warning">Partial flight · Solution limit reached</p>
      <div v-if="ui.trainTab === 'measure' || ui.trainTab === 'evolution'" class="sky">
        <dl class="ui-readings">
          <dt>Clouds</dt>
          <dd>{{ clouds }}</dd>
        </dl>
        <p v-if="optics.clouds">
          Clouds can dim the light reaching the observer without changing the source.
        </p>
      </div>
      <div v-if="ui.trainTab === 'measure'">
        <TrainMetrics v-if="sample" :sample="sample" />
        <p>
          {{ record.count }} deposits · {{ record.branchIds.length }}
          {{ record.branchIds.length === 1 ? 'branch' : 'branches' }} ·
          {{ (record.energyJ / 1000).toPrecision(4) }} kJ dissipated
        </p>
      </div>
      <TrainControls
        v-show="ui.trainTab !== 'measure'"
        :inspection="ui"
        :record="record"
        :compact="compact"
      >
        <button class="ui-danger" @click="emit('remove')">End experiment</button>
      </TrainControls>
      <p>
        Illustrative train · The graph shows relative light at the source. Received light includes
        distance, extinction, terrain and any clouds.
      </p>
    </template>
    <template #timeline="{ compact, hide }">
      <TrainTimeline
        ref="timeline"
        :compact="compact"
        :display="display"
        :inspection="ui"
        :record="record"
        v-model:playing="playing"
        v-model:rate="rate"
        @hide="hide"
        @seek="(ms, play) => emit('seek', ms, play)"
      />
    </template>
  </StudyFlyout>
</template>
<style scoped>
.sky {
  margin: 0 0 10px;
}
.sky p {
  font-size: var(--size-note);
  margin: var(--space-1) 0;
}
.ruler {
  position: absolute;
  right: var(--desk-right);
  bottom: var(--base);
  background: var(--label-background);
  padding-bottom: 3px;
  border-bottom: 1px solid currentColor;
  text-align: center;
  color: var(--secondary);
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
.separate .ruler {
  bottom: calc(var(--base) + var(--plot) + 10px);
}
@media (max-width: 760px), (max-height: 600px) {
  .ruler {
    top: calc(var(--pad-top) + 60px);
    bottom: auto !important;
  }
}
</style>
