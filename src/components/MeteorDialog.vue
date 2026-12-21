<script setup lang="ts">
import { computed, inject, nextTick, ref, useTemplateRef, watch } from 'vue'
import { standalone, magnitude } from '../observer/measurements'
import { Sparkles, Telescope, Undo2 } from '@lucide/vue'
import { meteorActionsKey } from '../observer/meteorActions'
import { structureLabels } from '../simulation/fragmentation/settings'
import type { FlightInspection } from '../observer/useFlightInspection'
import PanelClose from './PanelClose.vue'
import MeteorPlacement from './MeteorPlacement.vue'
import { offsetText } from '../observer/meteorSchedule'
const props = defineProps<{ inspection: FlightInspection }>()
const actions = inject(meteorActionsKey)!
const { state, preview, events } = actions
const heading = useTemplateRef('heading')
const more = ref('')
const cards = useTemplateRef<HTMLElement[]>('cards')
const cancel = useTemplateRef('cancel')
const destructive = computed(() => state.page === 'remove' || state.page === 'undo')
const restoring = computed(() => state.target?.definition.role === 'replacement')
const title = computed(() =>
  state.page === 'applied'
    ? 'Applied version'
    : state.page === 'list'
      ? 'Authored meteors'
      : state.page === 'undo'
        ? 'Undo meteor change?'
        : state.page === 'remove'
          ? restoring.value
            ? 'Restore original meteor?'
            : 'Remove meteor?'
          : state.target
            ? 'Update meteor'
            : 'Apply meteor to sky',
)
const verb = computed(() =>
  state.page === 'undo'
    ? 'Undo change'
    : state.page === 'remove'
      ? restoring.value
        ? 'Restore original'
        : 'Remove meteor'
      : state.target
        ? 'Update meteor'
        : 'Apply to sky',
)
const proposed = computed(() => preview.value?.value)
const visibility = computed(() =>
  proposed.value && props.inspection.active ? actions.visible(props.inspection.active) : null,
)
const listed = computed(() =>
  state.page === 'list'
    ? events.value.map((event) => ({ event, info: actions.visible(event.solution) }))
    : [],
)
const baseline = computed(() => {
  const flight =
    state.target?.solution ??
    props.inspection.solutions.find((s) => s.model === props.inspection.skyModel)
  return flight ? actions.visible(flight).mag : null
})
const comparison = computed(() => {
  const a = baseline.value,
    b = visibility.value?.mag
  if (a == null || b == null || Math.abs(a - b) < 0.01) return ''
  const ratio = 10 ** (Math.abs(a - b) / 2.5)
  return (
    ratio.toLocaleString('en-US', { maximumSignificantDigits: 3 }) +
    '× ' +
    (a > b ? 'brighter' : 'fainter')
  )
})
const mass = (mg: number) => standalone(mg, 'mg', { significantDigits: 5 })
const time = (at: number) => new Date(at).toISOString().replace('T', ' ').replace('Z', ' UTC')
watch(
  () => state.page,
  async (page) => {
    if (!page) return
    await nextTick()
    if (page === 'edit') more.value = ''
    if (page === 'list' && state.focus) {
      const target = cards.value?.find((card) => card.dataset.event === state.focus)
      state.focus = null
      if (target) {
        target.focus()
        target.scrollIntoView({ block: 'nearest' })
        return
      }
    }
    if (destructive.value) cancel.value?.focus()
    else heading.value?.focus()
  },
  { flush: 'post', immediate: true },
)
</script>

<template>
  <MeteorPlacement v-if="state.page === 'edit' && state.edit" :edit="state.edit" />
  <div v-else-if="state.page" class="body">
    <div class="headline">
      <h2 id="meteor-title" ref="heading" tabindex="-1" class="ui-heading">{{ title }}</h2>
      <PanelClose label="Close meteor dialog" @click="actions.close" />
    </div>
    <div class="scroll ui-scroll">
      <template v-if="state.page === 'list'">
        <p v-if="state.error" role="alert">{{ state.error }}</p>
        <p v-if="state.notice" role="status">{{ state.notice }}</p>
        <p v-if="!events.length">No authored meteors remain in this sky.</p>
        <article
          v-for="{ event, info } of listed"
          :key="event.definition.id"
          ref="cards"
          tabindex="-1"
          :data-event="event.definition.id"
          :aria-label="event.shower.singular + ' · ' + time(event.entry.utcMs)"
        >
          <strong
            >{{ event.shower.singular }} ·
            {{ event.definition.role === 'replacement' ? 'Replacement' : 'Addition' }}</strong
          >
          <time class="ui-number">{{ time(event.entry.utcMs) }}</time>
          <p>
            {{
              event.definition.time.kind === 'relative'
                ? offsetText(event.definition.time.offsetMs) + ' from start'
                : 'Fixed UTC'
            }}
            · {{ event.definition.placement ? 'Relocated' : 'Original location' }}
          </p>
          <p>
            {{ mass(event.entry.massMg) }} ·
            {{
              event.definition.breakup ? structureLabels[event.definition.breakup.mode] : 'Intact'
            }}
          </p>
          <p v-if="info.reason || info.warning">{{ info.reason || info.warning }}</p>
          <div class="row">
            <button class="ui-primary" :disabled="!!info.reason" @click="actions.play(event)">
              <Telescope :size="16" aria-hidden="true" />{{
                actions.flights() ? 'Watch' : 'Enable flights and watch'
              }}
            </button>
            <button class="ui-button" @click="actions.inspect(event)">Inspect</button>
            <button
              class="ui-button"
              aria-label="Edit timing and location"
              @click="actions.edit(event)"
            >
              Edit
            </button>
            <button
              class="ui-button"
              :aria-expanded="more === event.entry.id"
              @click="more = more === event.entry.id ? '' : event.entry.id"
            >
              More
            </button>
          </div>
          <div class="row" v-if="more === event.entry.id">
            <button class="ui-button" @click="actions.edit(event, true)">Duplicate</button>
            <button class="ui-button ui-danger" @click="actions.remove(event)">
              {{ event.definition.role === 'replacement' ? 'Restore original' : 'Remove' }}
            </button>
          </div>
        </article>
        <button v-if="state.undo" class="ui-button undo" @click="actions.undo">
          <Undo2 :size="16" aria-hidden="true" /> Undo meteor change
        </button>
      </template>
      <template v-else-if="state.page === 'applied' && state.target">
        <strong>{{ state.target.shower.singular }} · {{ time(state.target.entry.utcMs) }}</strong>
        <dl class="ui-readings">
          <dt>Mass</dt>
          <dd>{{ mass(state.target.entry.massMg) }}</dd>
          <dt>Air-relative speed</dt>
          <dd>{{ state.target.entry.relativeKmS.toFixed(2) }} km/s</dd>
          <dt>Density</dt>
          <dd>{{ state.target.definition.experiment.densityKgM3 }} kg/m³</dd>
          <dt>Efficiency</dt>
          <dd>{{ state.target.definition.experiment.efficiencyPercent }}%</dd>
          <dt>Structure</dt>
          <dd>
            {{
              state.target.definition.breakup
                ? structureLabels[state.target.definition.breakup.mode]
                : 'Intact'
            }}
          </dd>
          <dt>Emission</dt>
          <dd>{{ state.target.definition.spectrum?.kind ?? 'Broadband' }}</dd>
          <dt>Brightest received</dt>
          <dd>{{ baseline == null ? 'No light' : magnitude(baseline) + ' mag' }}</dd>
        </dl>
        <p>Your preview stays private until you update this meteor.</p>
        <button class="ui-primary" @click="actions.close">Return to experiment</button>
      </template>
      <template v-else-if="destructive">
        <strong v-if="state.target"
          >{{ state.target.shower.singular }} · {{ time(state.target.entry.utcMs) }}</strong
        >
        <p v-if="state.page === 'undo'">
          Return the working sky to the state before your last meteor change.
        </p>
        <p v-else-if="restoring && state.target && actions.sourcePresent(state.target)">
          Remove the replacement and restore the generated meteor in this sky.
        </p>
        <p v-else-if="restoring">
          This sky’s shower, seed or mass filter excludes the original. Removing the replacement
          will leave neither version visible here.
        </p>
        <p v-else>Remove this independent meteor. Other events stay in the sky.</p>
        <p v-if="actions.discardsPrivateStudy()">
          This will also discard the private experiment and studies for this meteor.
        </p>
        <p v-if="inspection.inspecting">
          This can also replace the current experiment and any unapplied changes to this meteor.
        </p>
        <p>Saved scenarios stay unchanged until you save.</p>
      </template>
      <template v-else-if="proposed">
        <div class="identity">
          <Sparkles :size="17" aria-hidden="true" />{{ proposed.shower.singular }} · Whole meteor
        </div>
        <dl class="ui-readings">
          <dt>Mass</dt>
          <dd>
            {{ mass(state.target?.entry.massMg ?? proposed.original.massMg) }} →
            {{ mass(proposed.entry.massMg) }}
          </dd>
          <dt>Air-relative speed at entry</dt>
          <dd>{{ proposed.entry.relativeKmS.toFixed(2) }} km/s</dd>
          <dt>Structure</dt>
          <dd>
            {{
              proposed.definition.breakup
                ? structureLabels[proposed.definition.breakup.mode]
                : 'Intact'
            }}
          </dd>
          <dt>Emission</dt>
          <dd>
            {{
              proposed.definition.spectrum?.kind === 'material'
                ? 'Material spectrum'
                : proposed.definition.spectrum
                  ? 'Line spectrum'
                  : 'Broadband'
            }}
          </dd>
          <template v-if="visibility?.mag != null">
            <dt>Brightest received</dt>
            <dd>
              <template v-if="baseline != null">{{ magnitude(baseline) }} → </template
              >{{ magnitude(visibility.mag) }} mag
            </dd>
          </template>
        </dl>
        <p v-if="comparison" class="accent">Approximately {{ comparison }} at this site</p>
        <details>
          <summary>Meteor details</summary>
          <p>
            Density {{ proposed.definition.experiment.densityKgM3 }} kg/m³ · Heat of ablation
            {{ proposed.definition.experiment.heatMJkg }} MJ/kg · Efficiency
            {{ proposed.definition.experiment.efficiencyPercent }}%
          </p>
          <p>
            The entry keeps its
            {{ state.target?.definition.placement ? 'relocated' : 'original' }} location. The
            observation keeps its shutter, display gain and lighting. Private comparisons, probes
            and studies stay separate.
          </p>
        </details>
        <fieldset v-if="!state.target" :disabled="state.busy">
          <legend>Placement</legend>
          <label class="radio"
            ><input type="radio" v-model="state.role" value="replacement" />Replace original
            meteor</label
          >
          <label class="radio"
            ><input type="radio" v-model="state.role" value="addition" />Add as a separate
            meteor</label
          >
          <label v-if="state.role === 'addition'"
            >Entry timing
            <select v-model="state.delay">
              <option :value="0">Same time</option>
              <option :value="5">5 seconds later</option>
              <option :value="10">10 seconds later</option>
            </select>
          </label>
          <p v-if="state.role === 'addition' && !state.delay">
            Both meteors can overlap and look like a single brighter event.
          </p>
        </fieldset>
        <p v-else>
          {{ restoring ? 'Replaces the generated meteor' : 'Independent addition' }} · Keeps its
          time and position.
        </p>
        <p class="ui-number">Entry · {{ time(proposed.entry.utcMs) }}</p>
        <label
          >Appearance
          <select v-model="state.look" :disabled="state.busy">
            <option v-if="state.target?.definition.appearance" value="keep">
              Keep applied appearance
            </option>
            <option value="sky">Use sky appearance</option>
            <option value="A">Use appearance A</option>
            <option value="B">Use appearance B</option>
          </select>
        </label>
        <p v-if="visibility?.reason || visibility?.warning" class="accent">
          {{ visibility.reason || visibility.warning }}
        </p>
        <p v-if="preview?.unchanged">This version is already in the sky.</p>
        <p>
          Changes the working sky only. Save separately to keep a named scenario in this browser.
          Authored skies cannot be exported yet.
        </p>
      </template>
      <p role="alert" v-else>{{ preview?.issue }}</p>
    </div>
    <div v-if="state.page !== 'list' && state.page !== 'applied'" class="bottom">
      <p v-if="state.busy" role="status">Preparing meteor…</p>
      <p v-if="state.error" role="alert">{{ state.error }} Your sky is unchanged.</p>
      <div class="row">
        <button ref="cancel" class="ui-button" @click="actions.close">Cancel</button>
        <button
          :class="destructive ? 'ui-button ui-danger' : 'ui-primary'"
          :disabled="state.busy || (!destructive && (!proposed || preview?.unchanged))"
          @click="actions.confirm"
        >
          {{ state.error ? 'Retry' : verb }}
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
article .row button {
  flex: auto;
  padding-inline: var(--space-2);
}
article:focus-visible {
  border-color: var(--mint);
}

.body {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  max-height: calc(var(--dialog-limit) - 2px);
  padding: var(--space-4);
  gap: var(--space-3);
  font-size: var(--size-body);
}
.headline,
.row,
label,
.identity {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.headline,
label {
  justify-content: space-between;
}
h2,
p,
dl {
  margin: 0;
}
.scroll {
  overflow: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-inline: 2px;
}
.scroll > * {
  flex-shrink: 0;
}
p,
dt,
time {
  line-height: 1.45;
  color: var(--secondary);
}
.identity,
.accent,
strong {
  color: var(--action);
}
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-2);
}
dd {
  margin: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
fieldset,
article {
  border: 1px solid var(--line);
  border-radius: var(--radius, 10px);
  padding: var(--space-3);
  margin: 0;
  min-width: 0;
}
.radio {
  justify-content: start;
  min-height: var(--target);
  cursor: pointer;
}
input[type='radio'] {
  accent-color: var(--action);
  width: 16px;
  height: 16px;
}
label {
  flex-wrap: wrap;
}
summary {
  cursor: pointer;
}
article {
  display: grid;
  gap: var(--space-2);
}
.row {
  flex-wrap: wrap;
}
button:not(.ui-icon),
select {
  padding-inline: var(--space-3);
  min-height: var(--target);
}
.bottom {
  border-top: 1px solid var(--line);
  padding-top: var(--space-3);
}
.bottom .row {
  justify-content: flex-end;
}
.bottom p {
  margin-bottom: var(--space-2);
}
[role='alert'] {
  color: var(--action);
}
@media (max-height: 420px) {
  .body {
    padding: var(--space-2);
    gap: var(--space-1);
  }
  .bottom {
    padding-top: var(--space-1);
  }
}
</style>
