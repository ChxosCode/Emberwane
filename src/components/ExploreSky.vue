<script setup lang="ts">
import { useShower } from '../observer/shower'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  ArrowRight,
  ChartScatter,
  ChevronDown,
  Crosshair,
  Flame,
  Galaxy,
  Orbit,
  Telescope,
  Wind,
  Mountain,
  MoonStar,
  Star,
  Sparkles,
  Split,
} from '@lucide/vue'
import { examples, type ExampleId, type ExampleStatus } from '../observer/examples'
import type { CalculationPhase } from '../observer/calculationTiming'
import PanelClose from './PanelClose.vue'

const props = defineProps<{
  inspecting: boolean
  map: boolean
  example: ExampleId | null
  physicsPhase: CalculationPhase
  skyPhase: CalculationPhase
  status: ExampleStatus
  error: string
  flights: boolean
}>()
const emit = defineEmits<{
  open: []
  close: []
  launch: [id: ExampleId]
  settings: []
  leave: []
  retry: []
  restart: [which: 'physics' | 'sky']
}>()
const chooser = ref<HTMLDialogElement | null>(null)
const progress = ref<HTMLDialogElement | null>(null)
const stalled = computed(() =>
  props.physicsPhase === 'stalled' ? 'physics' : props.skyPhase === 'stalled' ? 'sky' : null,
)
const slow = computed(() => props.physicsPhase === 'slow' || props.skyPhase === 'slow')
const icons = {
  watch: Telescope,
  watchPerseids: Telescope,
  moonlit: MoonStar,
  sky: Star,
  galaxy: Galaxy,
  demo: Sparkles,
  custom: Orbit,
  inspect: Crosshair,
  inspectPerseid: Crosshair,
  fireball: Flame,
  train: Wind,
  landscapes: Mountain,
  split: Split,
  erosion: ChartScatter,
}
const groups = [
  { title: 'Observe', ids: ['watch', 'watchPerseids', 'moonlit', 'sky', 'galaxy'] },
  { title: 'Investigate', ids: ['inspect', 'inspectPerseid', 'fireball', 'train', 'landscapes'] },
  { title: 'Compare exposures', ids: ['split', 'erosion'] },
  { title: '', ids: ['demo', 'custom'] },
] as const
const choices = computed(() => ({
  ...examples,
  custom: {
    label: 'Custom observation',
    description:
      props.example && props.map
        ? 'Start with this example’s settings.'
        : 'Choose a shower, place and time.',
  },
}))
const shower = useShower()
const mode = computed(() =>
  !props.map ? 'Demo shower' : props.flights ? shower.value.name : 'Sky map',
)
let holding = false
function show() {
  if (!chooser.value || chooser.value.open) return
  chooser.value.showModal()
  holding = true
  emit('open')
  chooser.value.scrollTo(0, 0)
}
function release() {
  if (!holding) return
  holding = false
  emit('close')
}
function close(destination?: ExampleId | 'custom' | 'leave') {
  if (!chooser.value?.open) return
  chooser.value.close()
  // Keep this hold until the destination has taken its own hold or bookmarked
  // the displayed instant. Native close events can arrive after a reopen.
  try {
    if (destination === 'custom') emit('settings')
    else if (destination === 'leave') emit('leave')
    else if (destination) emit('launch', destination)
  } finally {
    release()
  }
}
onBeforeUnmount(release)
watch(
  () => props.status,
  (status) => {
    if (status === 'loading' || status === 'failed') {
      if (!progress.value?.open) progress.value?.showModal()
    } else progress.value?.close()
  },
  { flush: 'post' },
)
</script>
<template>
  <div class="explore">
    <button
      v-if="!inspecting"
      type="button"
      aria-label="Explore"
      aria-describedby="sky-mode"
      aria-haspopup="dialog"
      class="launch glass"
      @click="show"
    >
      <span class="mode" id="sky-mode" :title="mode">{{ mode }}</span>
      <span class="action">Explore <ChevronDown :size="14" /></span>
    </button>
    <dialog
      ref="chooser"
      class="chooser"
      aria-labelledby="explore-title"
      @click.self="close()"
      @cancel.prevent="close()"
      @close="!chooser?.open && release()"
    >
      <section>
        <PanelClose class="close" label="Close Explore" @click="close()" />
        <div class="heading">
          <h2 id="explore-title">Explore the sky</h2>
          <button v-if="example" class="ui-button" @click="close('leave')">Leave example</button>
        </div>
        <div class="groups">
          <div
            v-for="group in groups"
            :key="group.title"
            class="options"
            :class="{ pair: group.ids.length === 2 }"
          >
            <h3 v-if="group.title" class="section-title">{{ group.title }}</h3>
            <button
              v-for="id in group.ids"
              :key="id"
              :class="{ highlight: id === 'watch' || id === 'watchPerseids' }"
              :aria-label="choices[id].label"
              :aria-describedby="'example-' + id"
              @click="close(id)"
            >
              <component :is="icons[id]" class="symbol" :size="21" />
              <span
                ><strong>{{ choices[id].label }}</strong>
                <small :id="'example-' + id">{{ choices[id].description }}</small></span
              >
              <ArrowRight :size="16" />
            </button>
          </div>
        </div>
        <p class="return-note">
          Leave an example to restore your previous view and saved experiment.
        </p>
      </section>
    </dialog>
    <dialog ref="progress" aria-labelledby="loading-title" @cancel.prevent="emit('leave')">
      <section>
        <h2 id="loading-title">{{ example ? examples[example].label : 'Explore' }}</h2>
        <p v-if="status === 'failed'" role="alert">{{ error }}</p>
        <p v-else-if="stalled" role="status">
          No calculation progress for 30 seconds. You can wait or restart.
        </p>
        <p v-else-if="slow" role="status">
          This example is taking longer than usual. Your observation is saved.
        </p>
        <p v-else role="status">
          {{ example === 'demo' ? 'Preparing the demo…' : 'Preparing the sky…' }}
        </p>
        <div class="progress-actions">
          <button class="ui-button" @click="emit('leave')">Leave example</button>
          <button v-if="status === 'failed'" class="ui-primary" @click="emit('retry')">
            Retry
          </button>
          <button v-else-if="stalled" class="ui-primary" @click="emit('restart', stalled)">
            Restart calculation
          </button>
        </div>
      </section>
    </dialog>
  </div>
</template>
<style scoped>
.explore {
  pointer-events: auto;
}
.launch,
.action {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.launch {
  border-radius: 999px;
  min-height: var(--target);
  padding-inline: var(--space-4) var(--space-3);
  gap: var(--space-3);
  font-size: var(--size-body);
  font-weight: 500;
  white-space: nowrap;
}
.launch:hover {
  border-color: var(--action);
}
.mode {
  max-width: clamp(100px, 32vw, 18em);
  overflow: hidden;
  text-overflow: ellipsis;
}
.action {
  color: var(--action-hover);
  border-left: 1px solid var(--line-strong);
  padding-left: var(--space-3);
}
dialog {
  width: min(450px, 94vw);
  max-height: 94dvh;
  text-align: left;
}
.chooser {
  width: min(760px, 94vw);
}
.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2);
  min-height: var(--control-height);
  margin-top: calc(var(--space-2) * -1);
  margin-right: var(--target);
}
.heading h2 {
  margin: 0;
}
.groups {
  margin-top: var(--space-4);
  display: grid;
  gap: var(--space-4);
}
.options {
  display: grid;
  gap: var(--space-2);
}
.options h3 {
  margin: 0;
}
@media (min-width: 620px) {
  .groups {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: var(--space-2);
  }
  .options {
    grid-template-rows: subgrid;
    grid-row: span 6;
  }
  .options.pair {
    grid-column: 1 / -1;
    grid-row: auto;
    grid-template-rows: auto;
    grid-template-columns: subgrid;
  }
  .pair h3 {
    grid-column: 1 / -1;
    margin-top: var(--space-2);
  }
}
.options button {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 16px;
  gap: var(--space-3);
  text-align: left;
  align-items: center;
  justify-items: start;
  border-radius: var(--radius-control);
  border: 1px solid var(--line);
  padding: var(--space-2) var(--space-3);
  background: var(--rest);
}
.options strong {
  font-size: var(--size-section);
  font-weight: 550;
}
.options small {
  display: block;
  line-height: 1.35;
  margin-top: var(--space-1);
  font-size: var(--size-note);
  text-wrap: balance;
  color: var(--secondary);
}
.options .symbol {
  color: var(--mint);
}
.options .highlight {
  background: var(--action);
  color: var(--action-ink);
}
.options .highlight :is(.symbol, small) {
  color: inherit;
}
.options .highlight:hover {
  background: var(--action-hover);
}
.options button:not(.highlight):hover {
  background: var(--hover);
  border-color: var(--selection-line);
}
.return-note {
  margin-top: var(--space-4);
  font-size: var(--size-note);
  color: var(--secondary);
}
.progress-actions {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-4);
}
[role='alert'] {
  color: var(--error);
}
@media (max-width: 480px) {
  .heading {
    margin-top: calc(var(--space-1) * -1);
  }
  .launch {
    flex-direction: column;
    align-items: start;
    gap: 1px;
    line-height: 1.12;
    border-radius: var(--radius-panel);
    padding: var(--space-1) var(--space-3);
  }
  .action {
    padding: 0;
    border: 0;
  }
  .mode {
    font-size: var(--size-note);
  }
}
@media (max-width: 619px), (max-height: 600px) {
  .options {
    gap: var(--space-1);
  }
  .options button {
    gap: var(--space-2);
    padding: var(--space-2);
  }
}
</style>
