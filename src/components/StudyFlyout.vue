<script setup lang="ts">
import GraphVisitBar from './GraphVisitBar.vue'
import ObserverSwitch from './ObserverSwitch.vue'
import WindPresets from './WindPresets.vue'
import { useTrainWind, windProfileLabel } from '../observer/trainWind'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  toRef,
  useTemplateRef,
  watch,
} from 'vue'
import { ChartSpline, ChevronDown, ChevronUp, Maximize2, Minimize2, X } from '@lucide/vue'
import type { FlightLayout } from '../observer/flightLayout'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { Recovery, RecoverySlot } from '../observer/useRecovery'
import type { Terrain } from '../observer/terrain'
import type { SummarySelection } from '../observer/summaryReadings'
import { useShortcuts, useShortcutTitle } from '../observer/shortcuts'
import { useInspectorLayout } from '../observer/useInspectorLayout'
import { useActionLayout } from '../observer/compactLayout'
import { usePanelFocus } from '../observer/usePanelFocus'
import ScientificSummary from './ScientificSummary.vue'

const props = defineProps<{
  inspection: FlightInspection
  display: FlightLayout
  selection: SummarySelection
  graphHidden: boolean
  workspace: 'train' | 'recovery'
  title: string
  detail: string
  tab: string
  study?: Recovery
  terrain?: Terrain
}>()
const emit = defineEmits<{ switch: [RecoverySlot] }>()
const ui = props.inspection
const { studyHeader, studyOverflow } = useActionLayout()
const studyName = useTemplateRef('studyName')
const stackedName = ref(false)
const display = props.display
const train = props.workspace === 'train'
const windPending = train ? useTrainWind().pending : undefined
const windLabel = computed(() => windProfileLabel(ui.trainSettings.wind))
const name = train ? 'Train settings' : 'Observer settings'
const shortcut = useShortcutTitle(),
  shortcuts = useShortcuts()
const root = useTemplateRef('root')
const drawer = useTemplateRef('drawer')
const graphToggle = useTemplateRef('graphToggle')
const chart = useTemplateRef('chart')
const open = props.study ? toRef(props.study, 'panelOpen') : toRef(ui, 'trainPanelOpen')
const {
  graph,
  compact,
  rail,
  conditions,
  folded,
  size,
  resize,
  toggleFold,
  layout,
  deckHeight,
  measure,
  events,
  cue,
} = useInspectorLayout(ui, display, root, drawer, open)
const expanded = computed(() => size.value === 'expanded')
function toggleGraph() {
  if (display.shown && chart.value?.contains(document.activeElement))
    graphToggle.value?.focus({ preventScroll: true })
  display.shown = !display.shown
}
const active = computed(() =>
  conditions.value ? 'conditions' : folded.value ? null : train ? 'train' : 'observer',
)
usePanelFocus(
  drawer,
  () => active.value,
  () => (props.study ? 'Observer ' + props.study.slot + ' settings' : 'Train settings'),
)
watch(
  () => props.tab,
  () => drawer.value?.scrollTo(0, 0),
  { flush: 'post' },
)
watch(
  () => display.shown,
  async (shown) => {
    if (!shown) return
    await nextTick()
    if (chart.value?.closest('.study-stack')?.scrollHeight)
      chart.value?.querySelector<HTMLElement>('select,button')?.scrollIntoView({ block: 'nearest' })
  },
)
// Browser font minimums and wider text spacing can outgrow a desktop header.
// Remember the room needed with the camera controls present. Measuring only
// the newly available space after moving them to More would cause a loop.
let headerObserver: ResizeObserver | undefined
let headerFrame = 0
onMounted(() => {
  measure()
  const name = studyName.value!
  const label = name.parentElement!
  const header = name.closest('header')!
  let needed = 0
  let nameWidth = 0
  function fit() {
    if (!name.offsetWidth) return
    if (studyOverflow.value || stackedName.value) {
      if (header.clientWidth < needed && name.offsetWidth >= nameWidth) return
      studyOverflow.value = false
      stackedName.value = false
    }
    if (label.clientWidth < name.offsetWidth) {
      nameWidth = name.offsetWidth
      needed = header.scrollWidth + nameWidth - label.clientWidth
      if (studyHeader.value) stackedName.value = true
      else studyOverflow.value = true
    }
  }
  headerObserver = new ResizeObserver(() => {
    cancelAnimationFrame(headerFrame)
    headerFrame = requestAnimationFrame(fit)
  })
  for (const el of [name, label, header]) headerObserver.observe(el)
  fit()
})
onBeforeUnmount(() => {
  headerObserver?.disconnect()
  cancelAnimationFrame(headerFrame)
  studyOverflow.value = false
})
defineExpose({ toggleGraph, toggleFold, measure })
</script>
<template>
  <div
    ref="root"
    class="ui-study carbon-study ui-controls"
    :class="[workspace, layout]"
    :style="{ '--deck': deckHeight + 'px' }"
    :data-graph-size="graph.size"
    :data-preview="JSON.stringify(ui.preview)"
  >
    <Teleport defer to="#flight-title">
      <div class="flight-identity" :class="{ 'stacked-study': stackedName }">
        <strong
          ><span ref="studyName">{{
            compact ? (train ? 'Train' : 'Recovery') : title
          }}</span></strong
        >
        <small
          ><span class="study-shower">{{ ui.shower.singular }} · </span>{{ detail }}</small
        >
      </div>
    </Teleport>
    <Teleport defer to="#flight-commands">
      <button
        ref="graphToggle"
        class="graph-toggle carbon-button"
        aria-label="Graph"
        :aria-pressed="display.shown"
        :aria-keyshortcuts="shortcuts ? 'G' : undefined"
        :title="shortcut('Show or hide the scientific graph', 'G')"
        @click="toggleGraph"
      >
        <ChartSpline /><span>Graph</span>
      </button>
    </Teleport>
    <Teleport defer :to="studyHeader ? '#more-camera' : '#flight-commands'">
      <div class="study-camera" :class="{ 'in-more': studyHeader }">
        <slot name="camera" :compact="studyHeader" />
      </div>
    </Teleport>
    <slot name="overlay" />
    <div class="study-stack">
      <section
        class="study-flyout"
        v-show="!graph.visiting"
        :class="train ? 'train-panel' : 'observer-panel'"
        :aria-label="name"
      >
        <ScientificSummary
          :workspace="workspace"
          :inspection="ui"
          :selection="selection"
          :folded="folded"
          v-bind="study && terrain ? { study, terrain } : {}"
          @switch="emit('switch', $event)"
          @reopen="resize('reopen')"
        />
        <slot name="status" />
        <nav
          v-show="!folded"
          class="study-tabs"
          :aria-label="train ? 'Train tools' : 'Observer tools'"
        >
          <template v-if="conditions"
            ><strong>Observing conditions</strong>
            <button
              type="button"
              class="carbon-icon"
              :aria-label="train ? 'Close train panel' : 'Close observer panel'"
              @click="ui.panel = null"
            >
              <X />
            </button>
          </template>
          <template v-else>
            <slot name="tabs" />
            <button
              v-if="compact && !rail"
              type="button"
              data-resize-editor
              class="carbon-icon resize"
              :aria-label="expanded ? 'Use half-height editor' : 'Expand editor'"
              @click="resize(expanded ? 'intermediate' : 'expanded')"
            >
              <component :is="expanded ? Minimize2 : Maximize2" />
            </button>
            <button
              type="button"
              data-resize-editor
              class="carbon-icon handle-grip"
              :aria-keyshortcuts="shortcuts ? 'K' : undefined"
              :title="shortcut('Fold editor', 'K')"
              :aria-label="'Collapse ' + name"
              :aria-expanded="!folded"
              :data-grip-direction="cue"
              v-on="events"
            >
              <component :is="compact && !rail ? ChevronDown : ChevronUp" />
            </button>
          </template>
        </nav>
        <div
          ref="drawer"
          v-show="!folded"
          :tabindex="!conditions && (tab === 'measure' || tab === 'readings') ? 0 : -1"
          @keydown.self.up.stop
          @keydown.self.down.stop
          class="study-editor ui-drawer"
          :aria-label="
            conditions
              ? 'Observing conditions'
              : train
                ? 'Atmospheric experiment'
                : 'Observer settings'
          "
          role="region"
        >
          <div v-show="!conditions"><slot :compact="compact" /></div>
          <slot name="conditions" v-if="conditions" />
        </div>
        <div id="study-feedback"></div>
      </section>
      <div
        ref="chart"
        v-show="display.shown"
        :inert="graphHidden || !display.shown"
        class="study-chart"
      >
        <slot name="timeline" :compact="compact" :hide="toggleGraph" />
        <GraphVisitBar
          :label="train ? 'Wind' : 'Observer'"
          :value="study ? study.slot : windLabel"
          :notice="windPending ? 'Unapplied wind edit' : (study?.notice ?? '')"
        >
          <span class="adjust-label">{{
            study ? 'Observer' : windLabel === 'Custom' ? 'Wind · Custom' : 'Wind'
          }}</span>
          <ObserverSwitch v-if="study" :slot-id="study.slot" @switch="emit('switch', $event)" />
          <WindPresets v-else :inspection="ui" />
        </GraphVisitBar>
      </div>
    </div>
    <!-- One live timeline owns both plot and transport. Moving or hiding the
       graph never unmounts the time controls or disconnects their seek action. -->
    <div id="study-playback" class="study-deck ui-deck"></div>
  </div>
</template>
