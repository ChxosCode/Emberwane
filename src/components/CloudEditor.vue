<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import {
  ChevronRight,
  Cloud,
  Dices,
  Wind,
  Undo2,
  Crosshair,
  LocateFixed,
  Move,
  Trash2,
  Copy,
  ArrowUp,
  Check,
} from '@lucide/vue'
import { research } from '../exploration/research'
import PinRange from './PinRange.vue'
import type { Observer } from '../observer/scenarioPreview'
import { chanceLabel } from '../observer/flightVisibility'
import { obstructionFor } from '../observer/terrain'
import { compassDirection } from '../observer/activityReadings'
import { skyAngles } from '../observer/viewSummary'
import { cloudQualityLabels, useCloudQuality } from '../observer/cloudQuality'
import {
  cloudPresets,
  cloudPreset,
  cloudRanges,
  type CloudPreset,
  type CloudInput,
} from '../simulation/clouds/config'
import { regionLimit } from '../simulation/clouds/weather'
import { estimateOpenSky } from '../simulation/clouds/edit'
import CloudRange from './CloudRange.vue'
import LiveLayerHeader from './LiveLayerHeader.vue'

const { app, available, visible } = defineProps<{
  app: Observer
  available: boolean
  visible: boolean
}>()
const tab = defineModel<'weather' | 'placements'>('tab', { required: true })
const emit = defineEmits<{
  quality: [event: MouseEvent]
  locate: []
  pin: [key: 'coverage' | 'scale' | 'speed']
}>()
const c = app.clouds
const quality = useCloudQuality()
const preset = computed(() => cloudPreset(c.current))
const appliedPreset = computed(() => (c.saved?.enabled ? preset.value : ''))
const group = ['coverage', 'scale', 'development', 'speed', 'heading'] as const
function canPin(key: CloudInput) {
  return key === 'coverage' || key === 'scale' || key === 'speed'
}
const count = computed(() => c.current.regions.length)
const selected = computed(() => c.current.regions.find((x) => x.id === c.selected))
const atLimit = computed(() => count.value >= regionLimit)
const seedText = ref(String(c.current.seed))
const seedValid = computed(() => /^\d{1,6}$/.test(seedText.value.trim()))
const feedback = ref('')
const confirm = ref<'reset' | 'clear' | null>(null)
const reading = shallowRef<ReturnType<typeof c.read>>(null)
const moved = computed(() => {
  const d = reading.value?.direction
  return (
    d &&
    (app.view.altitude !== d.altitudeDeg ||
      (d.altitudeDeg !== 90 && app.view.azimuth !== d.azimuthDeg))
  )
})
const limited = ref(false)

// The sky estimate samples a few hundred directions. Reserve hundredths
// of a percent for the individual direct-light probes.
function openSkyLabel(fraction: number) {
  const percent = Math.round(fraction * 100)
  if (percent === 0 && fraction > 0) return '<1%'
  if (percent === 100 && fraction < 1) return '>99%'
  return 'About ' + percent + '%'
}

function show(part: 'weather' | 'placements') {
  tab.value = part
  confirm.value = null
}
function select(id: number) {
  c.selected = id
  c.beyondHorizon = false
}
function measure() {
  const next = c.read()
  if (next) {
    reading.value = next
    limited.value = next.limited
  }
}
watch(
  [() => c.saved, () => app.terrain.value, () => app.conditions.value, () => app.auroraUI.science],
  () => {
    reading.value = null
    limited.value = false
  },
)
watch(
  () => c.saved,
  (value, previous, cleanup) => {
    if (!value || value.seed !== previous?.seed) seedText.value = String(c.current.seed)
    confirm.value = null
    feedback.value = ''
    // Only screen potentially dense compositions after a completed edit.
    // Full solar/lunar readings are requested explicitly.
    if (!value?.enabled || !value.regions.some((r) => r.kind === 'cloud') || value === previous)
      return
    const timer = setTimeout(() => {
      const env = app.currentOptics()
      if (!c.editing && env?.clouds && c.saved === value) {
        const open = estimateOpenSky(
          env,
          env.clouds.utcMs,
          app.terrain.value ? obstructionFor(app.terrain.value) : undefined,
        )
        limited.value = open !== null && open < 0.05
      }
    }, 300)
    cleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)
watch(
  () => visible,
  (shown) => {
    if (!shown) {
      confirm.value = null
      if (c.editing && !c.aim && !c.pending) c.cancel()
    }
  },
)
function choose(e: Event) {
  const input = e.target as HTMLSelectElement
  const next = input.value as CloudPreset
  input.value = appliedPreset.value
  void c.change(next)
}
function regenerate() {
  const seed = (c.current.seed + 1 + Math.floor(Math.random() * 999999)) % 1000000
  void c.edit(
    { kind: 'seed', seed },
    research ? 'New cloud pattern · ' + seed : 'New cloud pattern applied.',
  )
}
function applySeed() {
  if (seedValid.value)
    void c.edit({ kind: 'seed', seed: Number(seedText.value) }, 'Weather seed applied.')
}
async function copySeed() {
  try {
    await navigator.clipboard.writeText(String(c.current.seed))
    feedback.value = 'Seed copied.'
  } catch {
    feedback.value = 'Select the seed and copy it manually.'
  }
}
function shown(k: CloudInput) {
  const v = c.current[k]
  if (k === 'coverage')
    return v === 0
      ? 'Manual only'
      : v < 25
        ? 'Sparse'
        : v < 42
          ? 'Scattered'
          : v < 60
            ? 'Broken'
            : 'Heavy broken'
  if (k === 'heading') return compassDirection(v) + ' · ' + v + '°'
  return v + cloudRanges[k][4]
}
function label(k: CloudInput) {
  return k === 'development' ? 'Vertical growth' : cloudRanges[k][0]
}
function place(event: Event, type: 'cloud' | 'clearing', id?: number) {
  c.startPlacement(type, event.currentTarget as HTMLElement, id)
}
function locate(id: number) {
  if (c.locate(id)) emit('locate')
}
function bearing(id: number) {
  // Refresh the small placement list at the observation clock's second tick.
  void app.seconds.value
  const d = c.position(id)
  if (!d) return 'Beyond horizon'
  return compassDirection(d.azimuthDeg) + ' · ' + Math.round(d.altitudeDeg) + '° up'
}
function changeRegion(patch: { radius?: number; strength?: number }) {
  if (selected.value) c.slide({ kind: 'region', id: selected.value.id, patch })
}
function remove(id: number) {
  void c.edit({ kind: 'remove', id }, 'Placement removed.')
}
function accept() {
  if (confirm.value === 'reset') void c.change('reset')
  else void c.edit({ kind: 'clear' }, 'Placements cleared.')
  confirm.value = null
}
</script>

<template>
  <section aria-label="Cloud controls" class="cloud-editor">
    <LiveLayerHeader
      layer="Clouds"
      :enabled="c.enabled"
      :disabled="!available"
      :preview="c.editing && !c.aim"
      @toggle="c.pending ? c.cancel() : c.change(c.enabled ? 'off' : 'on')"
    >
      <template #action>
        <button
          v-if="available"
          class="carbon-button"
          type="button"
          :disabled="!c.canUndo || c.pending || c.editing"
          aria-description="Revert the most recent cloud or placement edit."
          @click="c.undo"
        >
          <Undo2 :size="15" aria-hidden="true" />Undo weather edit
        </button>
      </template>
      <select
        class="ui-field"
        aria-label="Weather preset"
        :value="appliedPreset"
        @change="choose"
        :disabled="c.pending"
      >
        <option v-if="!appliedPreset" value="" disabled>
          {{ c.saved?.enabled ? 'Custom' : 'Choose a preset…' }}
        </option>
        <option v-for="(option, key) in cloudPresets" :key="key" :value="key">
          {{ option.name }}
        </option>
      </select>
    </LiveLayerHeader>
    <small v-if="!available"
      >Save this sky and choose Save a copy → Use new atmosphere to enable clouds.</small
    >
    <template v-else>
      <div class="tabs" role="group" aria-label="Cloud editor section">
        <button
          v-for="part in ['weather', 'placements'] as const"
          :key="part"
          type="button"
          class="carbon-button"
          :aria-pressed="tab === part"
          @click="show(part)"
        >
          <Check v-if="tab === part" aria-hidden="true" />{{
            part === 'weather' ? 'Weather' : 'Placements'
          }}
          <span v-if="part === 'placements' && count" aria-hidden="true">{{ count }}</span>
        </button>
      </div>
      <div v-if="c.pending || c.error" class="row status">
        <small :role="c.error ? 'alert' : 'status'">{{ c.error || 'Preparing clouds…' }}</small>
        <button v-if="c.canRetry" class="carbon-button" type="button" @click="c.retry">
          Retry
        </button>
        <button class="carbon-button" type="button" @click="c.cancel">
          {{ c.error ? 'Dismiss' : 'Cancel' }}
        </button>
      </div>
      <span v-else-if="c.notice" role="status" class="ui-sr-only">{{ c.notice }}</span>
      <small v-if="c.beyondHorizon" role="status"
        >This placement has drifted beyond the horizon. Choose Move to reposition it.</small
      >
      <small v-if="limited" class="warn" role="status"
        >Very little open sky at last check. Try a clearing or reduce coverage.</small
      >
      <template v-if="tab === 'weather'">
        <small v-if="!c.saved?.enabled">
          <template v-if="c.saved">
            Turn on Clouds to resume
            {{ preset ? cloudPresets[preset].name : 'your custom weather' }}
            or choose a preset. Placements stay with this sky.
          </template>
          <template v-else>Turn on Clouds for Scattered or choose a preset.</template>
        </small>
        <template v-else>
          <div class="group">
            <template v-for="key in group" :key="key">
              <div v-if="key === 'speed'" class="movement">
                <Wind aria-hidden="true" :size="16" />Wind
                <ArrowUp
                  aria-hidden="true"
                  :size="16"
                  :style="{ transform: 'rotate(' + c.current.heading + 'deg)' }"
                />
              </div>
              <PinRange
                :name="canPin(key) ? 'cloud ' + label(key).toLowerCase() : ''"
                :disabled="c.pending"
                @pin="canPin(key) && emit('pin', key)"
              >
                <CloudRange
                  :name="label(key)"
                  :value="c.current[key]"
                  :text="shown(key)"
                  :announce-position="key === 'coverage'"
                  :min="cloudRanges[key][1]"
                  :max="cloudRanges[key][2]"
                  :step="cloudRanges[key][3]"
                  :disabled="c.pending"
                  :hint="
                    key === 'heading'
                      ? 'Direction of travel, clockwise from north.'
                      : key === 'coverage'
                        ? 'Amount generated, from zero to heavy broken.'
                        : undefined
                  "
                  @preview="c.slide({ kind: 'controls', patch: { [key]: $event } })"
                  @commit="c.finishSlider"
                  @discard="c.cancel"
                />
              </PinRange>
            </template>
            <small>{{
              c.current.speed
                ? 'Direction shows where the wind is going.'
                : 'Clouds still evolve in still air.'
            }}</small>
          </div>
          <small v-if="!c.current.coverage"
            >Manual only keeps your placements. Add a cloud in Placements.</small
          >
          <button
            type="button"
            class="carbon-button action"
            :disabled="c.pending || !c.current.coverage"
            data-cloud-regenerate
            aria-description="Change the generated cloud pattern while keeping your placements."
            @click="regenerate"
          >
            <Dices aria-hidden="true" />Regenerate
          </button>
          <details v-if="research" class="secondary">
            <summary>
              Weather seed <span>{{ c.current.seed }}</span>
            </summary>
            <div class="row seed">
              <input
                v-model="seedText"
                class="ui-field"
                data-cloud-seed
                aria-label="Weather seed"
                type="text"
                inputmode="numeric"
                :aria-invalid="!seedValid"
                :aria-describedby="seedValid ? undefined : 'cloud-seed-error'"
                @keydown.enter.prevent="applySeed"
                @keydown.esc.stop.prevent="seedText = String(c.current.seed)"
              />
              <button
                type="button"
                class="carbon-icon"
                aria-label="Copy applied seed"
                @click="copySeed"
              >
                <Copy />
              </button>
              <button
                type="button"
                class="carbon-button action"
                :disabled="!seedValid || c.pending || Number(seedText) === c.current.seed"
                @click="applySeed"
              >
                Apply seed
              </button>
            </div>
            <small v-if="!seedValid" id="cloud-seed-error" role="alert" class="warn"
              >Enter a whole number from 0 to 999999. Applied seed {{ c.current.seed }}.</small
            >
            <small v-else role="status">{{
              feedback || 'Changes the generated pattern. Placements stay in place.'
            }}</small>
          </details>
        </template>
        <button
          type="button"
          class="carbon-button row quality"
          aria-label="Cloud quality"
          @click="emit('quality', $event)"
        >
          Cloud quality <span>{{ cloudQualityLabels[quality.value] }}</span><ChevronRight
            aria-hidden="true"
          />
        </button>
      </template>
      <template v-else>
        <div class="row cloud-actions">
          <button
            class="carbon-button action"
            type="button"
            :disabled="atLimit || c.pending"
            @click="place($event, 'cloud')"
          >
            <Cloud aria-hidden="true" />Add cloud
          </button>
          <button
            class="carbon-button action"
            type="button"
            :disabled="atLimit || c.pending"
            @click="place($event, 'clearing')"
          >
            <Crosshair aria-hidden="true" />Clear a gap
          </button>
        </div>
        <small v-if="atLimit" class="warn" role="status"
          >All eight placements are in use. Remove one to add another.</small
        >
        <small v-else-if="!count"
          >Add a drifting cloud or open a pinned gap.
          {{
            c.saved && !c.saved.enabled
              ? 'Placing will switch clouds on.'
              : 'Preview the result before placing.'
          }}</small
        >
        <template v-if="count">
          <small v-if="!c.saved?.enabled"
            >Turn on Clouds to adjust placements. Adding a placement will turn clouds on.</small
          >
          <div class="row">
            <small>{{ count }} / {{ regionLimit }} placements</small
            ><small>Clearings take priority.</small>
          </div>
          <div role="group" aria-label="Saved placements" class="placements">
            <button
              v-for="r in c.current.regions"
              :key="r.id"
              class="carbon-button region"
              type="button"
              data-placement
              :aria-pressed="c.selected === r.id"
              @click="select(r.id)"
            >
              <component :is="r.kind === 'cloud' ? Cloud : Crosshair" aria-hidden="true" />
              <span
                >{{ r.kind === 'cloud' ? 'Cloud' : 'Clearing' }} {{ r.id
                }}<small>{{ bearing(r.id) }}</small></span
              >
              <small>{{ r.drift ? 'Drifting' : 'Pinned' }}</small><Check
                v-if="c.selected === r.id"
                aria-hidden="true"
              />
            </button>
          </div>
          <div v-if="selected && c.saved?.enabled" class="group">
            <div class="row">
              <strong
                >{{ selected.kind === 'cloud' ? 'Cloud' : 'Clearing' }} {{ selected.id }}</strong
              >
              <button type="button" class="carbon-button" @click="locate(selected.id)">
                <LocateFixed aria-hidden="true" />Locate
              </button>
            </div>
            <small v-if="c.position(selected.id)?.cleared" class="warn"
              >A clearing covers this cloud’s center.</small
            >
            <CloudRange
              name="Size"
              :value="selected.radius"
              :min="0.01"
              :max="12"
              :step="0.01"
              nonlinear
              :text="selected.radius.toFixed(2) + ' km radius'"
              :disabled="c.pending"
              @preview="changeRegion({ radius: $event })"
              @commit="c.finishSlider"
              @discard="c.cancel"
            />
            <CloudRange
              name="Strength"
              :value="Math.round(selected.strength * 100)"
              :min="0"
              :max="100"
              :step="1"
              :text="Math.round(selected.strength * 100) + '%'"
              :disabled="c.pending"
              @preview="changeRegion({ strength: $event / 100 })"
              @commit="c.finishSlider"
              @discard="c.cancel"
            />
            <label class="row follow"
              >Follow wind
              <input
                type="checkbox"
                :checked="selected.drift"
                :disabled="c.pending"
                @change="
                  c.edit(
                    { kind: 'region', id: selected.id, patch: { drift: !selected.drift } },
                    'Movement updated.',
                  )
                "
            /></label>
            <div class="row cloud-actions">
              <button
                class="carbon-button action"
                type="button"
                :disabled="c.pending"
                @click="place($event, selected.kind, selected.id)"
              >
                <Move aria-hidden="true" />Move
              </button>
              <button
                class="carbon-button action"
                type="button"
                :disabled="c.pending"
                @click="remove(selected.id)"
              >
                <Trash2 aria-hidden="true" />Remove
              </button>
            </div>
          </div>
          <button type="button" class="carbon-button" @click="confirm = 'clear'">
            Clear all placements
          </button>
        </template>
      </template>
      <details
        v-if="c.saved?.enabled"
        class="secondary"
        @toggle="($event.target as HTMLDetailsElement).open && measure()"
      >
        <summary>Conditions</summary>
        <small v-if="c.editing">Previewing changes · Finish editing to refresh readings.</small>
        <template v-else-if="reading">
          <small
            >Snapshot ·
            {{ new Date(reading.utcMs).toISOString().slice(11, research ? 23 : 19) }} UTC</small
          >
          <small>{{
            skyAngles(reading.direction.azimuthDeg, reading.direction.altitudeDeg)
          }}</small>
          <small v-if="moved" class="warn" role="status">
            Previous direction. Refresh to measure here.
          </small>
          <dl v-if="research">
            <dt>Open sky</dt>
            <dd>{{ reading.open === null ? 'Unavailable' : openSkyLabel(reading.open) }}</dd>
            <template
              v-for="(value, key) in {
                'Center transmission': reading.center,
                'Sun through clouds': reading.sun,
                'Moon through clouds': reading.moon,
              }"
              :key="key"
            >
              <dt>{{ key }}</dt>
              <dd>{{ value === null ? 'Unavailable' : chanceLabel(value) }}</dd>
            </template>
            <dt>Placements</dt>
            <dd>{{ count }}</dd>
          </dl>
          <dl v-else>
            <dt>Direct light at center</dt>
            <dd>{{ reading.center === null ? 'Obstructed' : chanceLabel(reading.center) }}</dd>
            <dt>Open sky</dt>
            <dd>{{ reading.open === null ? 'Unavailable' : openSkyLabel(reading.open) }}</dd>
          </dl>
          <small v-if="research"
            >Open sky estimates the share above the landscape that passes at least 95% of direct
            light.</small
          >
          <small v-else
            >Open sky estimates how much of the sky above the landscape is nearly cloud-free.</small
          >
        </template>
        <button
          class="carbon-button action"
          type="button"
          :disabled="c.editing || c.pending"
          @click="measure"
        >
          {{ reading ? 'Refresh conditions' : 'Read conditions' }}
        </button>
      </details>
      <button
        v-if="tab === 'weather' && c.saved && !confirm"
        class="carbon-button reset"
        type="button"
        @click="confirm = 'reset'"
      >
        Reset clouds
      </button>
      <div class="confirmation" v-if="confirm">
        <p>
          {{
            confirm === 'clear'
              ? 'Remove all local placements and keep the generated weather?'
              : 'Remove cloud settings and placements and restore original flash behavior?'
          }}
        </p>
        <div class="row cloud-actions">
          <button class="carbon-primary" type="button" @click="accept">
            Remove {{ confirm === 'clear' ? 'placements' : 'settings' }}
          </button>
          <button class="carbon-button" type="button" @click="confirm = null">Cancel</button>
        </div>
      </div>
    </template>
  </section>
</template>
<style scoped>
.cloud-editor {
  container-type: inline-size;
}
@container (max-width:282px) {
  .tabs button.carbon-button {
    gap: 3px;
    font-size: 13px;
  }
  .tabs button.carbon-button svg {
    width: 11px;
  }
  .cloud-editor .tabs {
    grid-template-columns: 0.88fr 1.12fr;
  }
  .region > small {
    font-size: 12px;
  }
}
.cloud-editor {
  display: grid;
  gap: 10px;
  grid-template-columns: minmax(0, 1fr);
  padding-block: 2px;
  color: var(--carbon-text);
  font: 400 14px/1.38 var(--carbon-sans);
}
.row,
.movement,
summary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: space-between;
}
.follow,
summary {
  min-height: var(--carbon-row);
  cursor: pointer;
}
input[type='checkbox'] {
  width: 18px;
  height: 18px;
  accent-color: var(--carbon-main);
  margin: 0;
}
.tabs,
.cloud-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}
.tabs {
  background: var(--carbon-deep);
  padding: 3px;
  border-radius: var(--carbon-radius);
}
.tabs .carbon-button {
  gap: 5px;
  min-width: 0;
  padding-inline: 4px;
}
.tabs .carbon-button svg {
  width: 14px;
}
.action {
  background: var(--carbon-field);
}
.seed input {
  min-width: 0;
  min-height: var(--carbon-row);
  width: 100%;
}
.seed {
  gap: 5px;
}
.seed input {
  width: 7em;
  flex: 1;
}
.group,
.placements {
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr);
}
.movement,
.group:has(.follow),
.secondary,
.confirmation {
  border-top: 1px solid var(--carbon-line);
  padding-top: 7px;
}
.movement {
  justify-content: flex-start;
  padding-bottom: 2px;
  font-weight: 500;
}
.movement svg:last-child,
.quality span,
summary span {
  margin-left: auto;
}
.movement svg:last-child {
  color: var(--carbon-soft);
}
small,
.quality span,
summary span {
  color: var(--carbon-soft);
  font-size: 13px;
  line-height: 1.35;
}
small {
  display: block;
}
summary {
  justify-content: flex-start;
  font-weight: 500;
}
summary::before {
  content: '›';
  font-size: 20px;
  line-height: 1;
  display: inline-block;
}
details[open] summary::before {
  transform: rotate(90deg);
}
details[open] > :not(summary) {
  margin-block: 4px;
}
.region {
  display: flex;
  justify-content: flex-start;
  text-align: left;
  padding: 7px 9px;
  min-width: 0;
}
.region span {
  flex: 1;
  min-width: 0;
}
.region small {
  margin-top: 2px;
}
.status small {
  flex: 1;
  min-width: 110px;
}
.warn,
small[role='alert'] {
  color: var(--carbon-warning);
}
.quality {
  padding: 0;
  justify-content: flex-start;
}
.reset {
  justify-self: start;
  padding-inline: 0;
  color: var(--carbon-soft);
}
.confirmation p {
  margin-block: 0 9px;
}
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px;
  padding: 7px 0;
}
dd {
  margin: 0;
  text-align: right;
  font: 13px var(--carbon-mono);
}
@media (max-width: 600px), (pointer: coarse) {
  .seed input,
  select {
    font-size: 16px;
  }
  .cloud-actions .carbon-button {
    padding-inline: 4px;
    gap: 5px;
  }
}
</style>
