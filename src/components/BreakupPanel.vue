<script setup lang="ts">
import StudyFeedback from './StudyFeedback.vue'
import {
  draftHint,
  compactRetentionHint,
  useFeedback,
  useProtection,
} from '../observer/workProtection'
import { hasWorkspaceDrafts } from '../observer/workspaceDrafts'

import ValidatedNumber from './ValidatedNumber.vue'
import { significant, standalone } from '../observer/measurements'
import { unitName } from '../observer/controlSemantics'
import { computed, ref } from 'vue'
import { ChevronRight, Repeat, RotateCcw, SlidersHorizontal, GitFork } from '@lucide/vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import { branchName, metricMass, releaseName } from '../observer/breakup'
import {
  breakupDefaults,
  structureLabels,
  triggerLabels,
} from '../simulation/fragmentation/settings'
import type { FragmentSettings, FragmentMode, TriggerKind } from '../simulation/fragmentation/types'

const { inspection: ui } = defineProps<{ inspection: FlightInspection }>()
const emit = defineEmits<{ seek: [time: number]; center: []; replay: [] }>()
const system = computed(() => ui.active?.system)
const editing = ref(!system.value || hasWorkspaceDrafts('investigation', 'breakup'))
const drafts = ref(new Set<string>())
defineExpose({
  hasDraft: computed(() => drafts.value.size > 0),
  showHistory() {
    editing.value = false
  },
})
const settings = computed(() => ui.breakup)
const modes: FragmentMode[] = ['split', 'dust', 'erosion', 'combined']
const { resetExperiment } = useProtection()
const { feedback, notify } = useFeedback()
const version = ref(0)
function clearDrafts() {
  drafts.value.clear()
  version.value++
}
function draft(key: string, editing: boolean) {
  if (editing) drafts.value.add(key)
  else drafts.value.delete(key)
}
const ready = computed(() => !drafts.value.size && ui.trialStatus === 'ready')
const selection = computed(() => ui.selectedBranch)
const status = computed(() => {
  if (drafts.value.size) return draftHint
  switch (ui.trialStatus) {
    case 'calculating':
      return 'Calculating trial…'
    case 'ready':
      return 'Trial ready · fixed efficiency'
    case 'failed':
      return ui.errors.experiment
    case 'idle':
      return ui.skyBreakup ? 'Original sky settings' : 'Select a mechanism to start.'
  }
})
const stamp = (ms: number) => '+' + ((ms - ui.start) / 1000).toFixed(3) + ' s'
function choose(value: string) {
  ui.componentId = value
  const b = selection.value
  if (b) {
    emit('seek', b.peakMs)
    emit('center')
  }
}
function change(value: FragmentSettings | null) {
  ui.editBreakup(value)
}
function patch(data: Partial<FragmentSettings>) {
  if (!settings.value) return
  change({ ...settings.value, ...data })
}
function setMode(e: Event) {
  clearDrafts()
  const value = (e.target as HTMLSelectElement).value
  change(value === 'intact' ? null : breakupDefaults(value as FragmentMode))
}
function setTrigger(e: Event) {
  drafts.value.delete('threshold')
  const trigger = (e.target as HTMLSelectElement).value as TriggerKind
  patch({ trigger, threshold: triggerLabels[trigger].initial })
}
interface Field {
  key: Exclude<keyof FragmentSettings, 'mode' | 'trigger'>
  name: string
  unit?: string
  min: number
  max: number
  percent?: boolean
  step?: number
}
const fields = computed<Field[]>(() => {
  const f = settings.value
  if (!f) return []
  const trigger = triggerLabels[f.trigger]
  const list: Field[] = [
    { key: 'threshold', name: 'Threshold', unit: trigger.unit, min: 0, max: trigger.max },
    {
      key: 'fraction',
      name: f.mode === 'erosion' ? 'Erosion cap' : 'Released mass',
      unit: '%',
      min: 0.01,
      max: 100,
      percent: true,
    },
  ]
  if (f.mode === 'split' || f.mode === 'combined')
    list.push({ key: 'count', name: 'Equal fragments', min: 1, max: 64, step: 1 })
  if (f.mode === 'combined')
    list.push({
      key: 'dustFraction',
      name: 'Reserved for erosion',
      unit: '%',
      min: 0,
      max: 100,
      percent: true,
    })
  if (f.mode === 'erosion' || f.mode === 'combined')
    list.push(
      { key: 'erosion', name: 'Erosion', unit: 'kg/MJ', min: 0, max: 100 },
      { key: 'batches', name: 'Release batches', min: 1, max: 8, step: 1 },
    )
  if (f.mode !== 'split')
    list.push(
      { key: 'minDiameterUm', name: 'Smallest grain', unit: 'µm', min: 1, max: f.maxDiameterUm },
      { key: 'maxDiameterUm', name: 'Largest grain', unit: 'µm', min: f.minDiameterUm, max: 1000 },
      { key: 'index', name: 'Grain mass index', min: 0.1, max: 4 },
      { key: 'bins', name: 'Mass bins', min: 1, max: 16, step: 1 },
    )
  return list
})
function display(f: Field) {
  return Number((settings.value![f.key] * (f.percent ? 100 : 1)).toPrecision(7))
}
function applied(f: Field) {
  const previous = ui.lastSuccessfulBreakup
  const selected = settings.value
  if (
    !previous ||
    !selected ||
    selected.mode !== previous.mode ||
    (f.key === 'threshold' && selected.trigger !== previous.trigger)
  )
    return display(f)
  return Number((previous[f.key] * (f.percent ? 100 : 1)).toPrecision(7))
}
function timedSplit() {
  change({ ...breakupDefaults('split'), trigger: 'time', threshold: 1.15 })
}
function resetBreakup() {
  clearDrafts()
  if (ui.applied) ui.editBreakup(ui.applied.definition.breakup)
  else ui.resetBreakup()
  notify(ui.applied ? 'Applied breakup restored' : 'Original breakup restored')
}
function resetTrial() {
  resetExperiment(!!drafts.value.size, () => {
    clearDrafts()
    ui.resetTrial()
    notify(
      ui.applied
        ? 'Experiment reset to the applied meteor'
        : 'Experiment reset to the original meteor',
    )
  })
}
function showTrial() {
  ui.componentId = ''
  ui.activate('experiment')
  editing.value = false
  if (ui.active?.light.peak) emit('seek', ui.active.peakMs)
  emit('center')
}
function inspectInstant(t: number) {
  ui.componentId = ''
  emit('seek', ui.start + t * 1000)
  emit('center')
}
const activeCount = computed(
  () => system.value?.branches.filter((b) => !!b.sampleMotion(ui.utcMs)).length ?? 0,
)
function showHistoryTab() {
  editing.value = false
  clearDrafts()
}
</script>
<template>
  <div class="breakup">
    <div class="tabs ui-segments" role="group" aria-label="Breakup tools">
      <button :aria-pressed="!editing" @click="showHistoryTab">
        <GitFork :size="14" />History
      </button>
      <button :aria-pressed="editing" @click="editing = true">
        <SlidersHorizontal :size="14" />Configure
      </button>
    </div>
    <template v-if="editing">
      <p>Private trial · Changes affect this meteor only.</p>
      <label
        >Mechanism
        <select
          aria-label="Breakup mechanism"
          :value="settings?.mode ?? 'intact'"
          @change="setMode"
        >
          <option value="intact">Intact</option>
          <option v-for="mode in modes" :key="mode" :value="mode">
            {{ structureLabels[mode] }}
          </option>
        </select>
      </label>
      <template v-if="settings">
        <label
          >Trigger
          <select aria-label="Breakup trigger" :value="settings.trigger" @change="setTrigger">
            <option v-for="(option, key) in triggerLabels" :key="key" :value="key">
              {{ option.name }}
            </option>
          </select>
        </label>
        <template
          v-for="field in fields"
          :key="field.key + version + (field.key === 'threshold' ? settings.trigger : '')"
        >
          <h4 v-if="field.key === 'fraction'">Mass release</h4>
          <h4 v-else-if="field.key === 'erosion'">Erosion rate and timing</h4>
          <h4 v-else-if="field.key === 'minDiameterUm'">Grain distribution</h4>
          <ValidatedNumber
            draft-scope="investigation"
            draft-editor="breakup"
            :draft-field="field.key"
            class="setting"
            inline
            :name="field.unit ? field.name + ' (' + field.unit + ')' : field.name"
            :spoken-unit="unitName(field.unit ?? '')"
            :value="display(field)"
            :applied="applied(field)"
            :min="field.min"
            :max="field.max"
            :integer="field.step === 1"
            @draft="draft(field.key, $event)"
            @commit="patch({ [field.key]: $event / (field.percent ? 100 : 1) })"
          />
        </template>
        <p v-if="settings.mode === 'split'">
          The released mass is divided evenly. Any remaining mass stays in a separate remnant.
        </p>
        <p v-else-if="settings.mode === 'dust'">
          A single burst transfers solids into weighted grain groups. Diameters are in micrometers.
        </p>
        <p v-else-if="settings.mode === 'combined'">
          The remnant sheds the reserved share over time. The rest of the released mass splits
          immediately.
        </p>
        <p v-else>
          Grains leave the body in batches as drag work accumulates. The cap is a share of the mass
          at onset.
        </p>
        <p v-if="settings.mode === 'combined' || settings.mode === 'erosion'">
          Finite release batches approximate erosion. Peak brightness can change with batch count.
        </p>
      </template>
      <button v-else class="wide" @click="timedSplit">
        Try 8 fragments at +1.15 s <ChevronRight :size="14" />
      </button>
      <button v-if="ui.skyBreakup && !ui.trial" class="wide" @click="change(null)">
        Compare with intact body
      </button>
      <div
        class="status experiment-status"
        :class="{ error: drafts.size || ui.trialStatus === 'failed' }"
      >
        {{ status }}
      </div>
      <button class="wide focus" v-if="ready" @click="showTrial">
        Inspect trial emission peak <ChevronRight :size="14" />
      </button>
    </template>
    <p
      v-else-if="ui.current === 'experiment' && !ready"
      :class="{ error: ui.trialStatus === 'failed' }"
    >
      {{ status }}
    </p>
    <template v-else-if="system">
      <div class="line title">
        <strong>{{ structureLabels[system.settings.mode] }}</strong><span
          >{{ activeCount }} active {{ activeCount === 1 ? 'track' : 'tracks' }}</span
        >
      </div>
      <label class="target"
        >Inspect
        <select
          aria-label="Inspect flight component"
          aria-description="Selecting a track centers it at its emission peak."
          :value="ui.componentId"
          @change="choose(($event.target as HTMLSelectElement).value)"
        >
          <option value="">Entire event</option>
          <option
            v-for="b in system.branches.filter((b) => b.endMs > b.startMs)"
            :key="b.id"
            :value="b.id"
          >
            {{ branchName(b, system) }} · {{ stamp(b.startMs) }}
          </option>
        </select>
      </label>
      <div class="line targets">
        <span class="ui-number" v-if="selection"
          >{{ stamp(selection.startMs) }} – {{ stamp(selection.endMs) }}</span
        >
        <select v-else aria-label="Camera target" v-model="ui.tracking" @change="emit('center')">
          <option value="leader">Leading body</option>
          <option value="remnant">Main remnant</option>
          <option value="centroid">Brightness center</option>
        </select>
        <button class="follow" :aria-pressed="ui.follow" @click="ui.follow = !ui.follow">
          {{ ui.follow ? 'Following' : 'Follow target' }}
        </button>
      </div>
      <p v-if="selection && selection.multiplicity !== 1">
        {{ significant(selection.multiplicity) }} equivalent pieces. Light and mass include the
        group.
      </p>
      <p v-else-if="!selection">
        Light and solid mass include every track. Positions and speeds describe the leader.
      </p>
      <div v-if="system.events.length" class="summary">
        <span v-if="system.branches.some((b) => b.kind === 'fragment')"
          >{{ system.settings.count }}
          {{ system.settings.count === 1 ? 'fragment' : 'fragments' }}</span
        >
        <span v-if="system.branches.some((b) => b.kind === 'grain')"
          >{{ system.branches.filter((b) => b.kind === 'grain').length }} grain groups</span
        >
        <span
          >{{ system.branches.length }}
          {{ system.branches.length === 1 ? 'track' : 'tracks' }}</span
        >
      </div>
      <div class="events" v-if="system.events.length">
        <h4>Jump to a release</h4>
        <button
          v-for="(event, i) in system.events"
          :key="i"
          class="event"
          :aria-label="'Seek ' + releaseName(event) + ' ' + (i + 1)"
          @click="inspectInstant(event.elapsedS)"
        >
          <span
            >{{ releaseName(event)
            }}<small
              >{{ (event.altitudeM / 1000).toFixed(2) }} km ·
              {{ (event.pressurePa / 1000).toFixed(2) }} kPa</small
            ></span
          >
          <span
            >{{ stamp(ui.start + event.elapsedS * 1000)
            }}<small>{{ event.releasedKg ? metricMass(event.releasedKg) : 'Onset' }}</small></span
          >
        </button>
      </div>
      <p v-else class="status">No solid transfer. The body stayed intact.</p>
      <h4>Whole event · Mass and energy</h4>
      <div class="ledger">
        <div class="line">
          <span>Entry mass</span><b class="ui-number">{{ metricMass(system.budget.initialKg) }}</b>
        </div>
        <div class="line">
          <span>Vaporized</span><b class="ui-number">{{ metricMass(system.budget.vaporizedKg) }}</b>
        </div>
        <div class="line">
          <span>Final solid mass</span
          ><b class="ui-number">{{ metricMass(system.budget.residualKg) }}</b>
        </div>
        <div class="line">
          <span>Optical energy</span
          ><b class="ui-number">{{ standalone(system.budget.opticalJ, 'J') }}</b>
        </div>
      </div>
    </template>
    <template v-else>
      <p>
        This prediction follows one body. Choose a breakup model to compare it with a thermal trial.
      </p>
      <button v-if="ready && ui.current !== 'experiment'" class="wide focus" @click="showTrial">
        Show experiment
      </button>
      <button class="wide" @click="editing = true">Configure trial</button>
    </template>
    <StudyFeedback :message="feedback" />
    <template v-if="ui.trial">
      <template v-if="ui.trialStatus === 'failed'">
        <p v-if="!editing && ui.current !== 'experiment'" class="status error experiment-status">
          {{ status }}
        </p>
        <button
          v-if="!ui.atSolverLimit('experiment')"
          class="wide"
          :disabled="!!drafts.size"
          @click="ui.retryTrial"
        >
          Retry
        </button>
        <button v-else-if="!editing" class="wide" @click="editing = true">Edit breakup</button>
        <button class="wide" @click="ui.restorePreviousTrial">Restore previous settings</button>
      </template>
      <p>Reset breakup keeps your physical inputs. {{ compactRetentionHint }}</p>
      <div class="bottom">
        <button @click="resetBreakup"><RotateCcw :size="14" />Reset breakup</button>
        <button :disabled="!ready" @click="$emit('replay')"><Repeat :size="14" />Loop trial</button>
      </div>
      <button class="wide ui-danger" @click="resetTrial">Reset entire experiment</button>
    </template>
  </div>
</template>
<style scoped>
.setting {
  margin: var(--space-2) 0;
}
.breakup {
  font-size: var(--size-body);
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
.bottom,
.line,
label {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.tabs,
.bottom {
  margin: var(--space-1) 0 var(--space-3);
}
.bottom {
  margin-top: var(--space-3);
}
.bottom button {
  flex: 1;
}
.line,
.event {
  justify-content: space-between;
}
.title {
  margin: var(--space-3) 0;
  color: var(--mint);
  flex-wrap: wrap;
}
.title strong {
  font-size: var(--size-section);
  font-weight: 550;
}
.focus {
  color: var(--mint);
  background: var(--selected);
}
label {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(76px, 38%);
  margin: var(--space-2) 0;
}
label:has(select) {
  grid-template-columns: auto minmax(0, 1fr);
}
input,
select {
  min-width: 0;
  width: 100%;
}
input {
  text-align: right;
}
p,
.status,
small {
  font-size: var(--size-note);
  color: var(--muted);
  line-height: 1.45;
}
p,
.status {
  margin: var(--space-2) 0;
}
.status,
.event span + span {
  color: var(--action);
}
.error {
  color: var(--error);
}
.wide,
.event {
  width: 100%;
  margin: var(--space-1) 0;
}
.event {
  text-align: left;
  padding: var(--space-2);
}
.event span + span {
  text-align: right;
  font: var(--size-note) var(--font-mono);
}
small {
  display: block;
  margin-top: 2px;
}
h4 {
  margin: var(--space-3) 0 var(--space-2);
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
  font-size: var(--size-section);
  font-weight: 550;
  color: var(--text);
}
.ledger {
  display: grid;
  gap: var(--space-2);
}
.ledger b {
  color: var(--text);
  font-size: var(--size-note);
  font-weight: 400;
}
.follow,
.targets {
  font-size: var(--size-note);
}
.targets select {
  flex: 1;
  width: auto;
}
.summary {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--space-1);
  color: var(--mint);
  border-top: 1px solid var(--line);
  padding: var(--space-3) 0 var(--space-1);
  font-size: var(--size-note);
}
@media (pointer: coarse) {
  button,
  select,
  input {
    min-height: var(--target);
  }
}
</style>
