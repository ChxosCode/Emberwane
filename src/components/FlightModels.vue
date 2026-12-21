<script setup lang="ts">
import { useShortcutTitle } from '../observer/shortcuts'
import { Layers } from '@lucide/vue'
import type { FlightSolution, Model } from '../simulation/solutions'
import { modelColors, modelLabels } from '../observer/plot'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { cardQuantity } from '../observer/flightModelInfo'

interface Card {
  model: Model
  confidence: string
  scope: string
  reason: string | null
  solution: FlightSolution | undefined
  error: string | false | undefined
  reading: string
}

const shortcut = useShortcutTitle()
const {
  inspection: ui,
  cards,
  quantity,
  embedded,
} = defineProps<{
  inspection: FlightInspection
  cards: readonly Card[]
  quantity: ReturnType<typeof cardQuantity>
  embedded?: boolean
}>()
const emit = defineEmits<{ peak: [model: Model] }>()

function matchesSky(model: Model) {
  if (ui.applied) return false
  return (
    model === ui.skyModel &&
    !(model === 'thermal' && (ui.appliedThermal?.shell || ui.appliedThermal?.camo))
  )
}

function peakTime(card: Card) {
  return card.solution?.light.peak && !(card.model === 'thermal' && ui.thermalUnapplied)
    ? ((card.solution.peakMs - ui.start) / 1000).toFixed(3) + ' s'
    : '—'
}

function describe(card: Card, peak = false) {
  if (card.reason) return card.reason
  if (card.model === 'thermal' && ui.thermalPreview)
    return ui.thermalPreview + ' · Unapplied change'
  if (card.error) return card.error
  const time = peak && peakTime(card)
  return [
    card.confidence,
    ui.applied &&
      card.model === 'experiment' &&
      (ui.appliedMatch ? 'Applied meteor' : 'Private preview'),
    matchesSky(card.model) && 'Sky model',
    card.solution?.photometry.id === 'camo' && 'CAMO',
    card.scope,
    !card.solution
      ? card.reading
      : time
        ? time === '—'
          ? 'No emission peak'
          : time + ' after entry'
        : quantity.label + ' · ' + card.reading,
  ]
    .filter(Boolean)
    .join(' · ')
}
</script>

<template>
  <div class="picker" :class="{ embedded, comparing: ui.compare, fallback: quantity.fallback }">
    <div class="model-head">
      <strong>{{ quantity.fallback ? quantity.label : 'Flight model' }}</strong>
      <button
        :aria-pressed="ui.compare"
        :disabled="!ui.canCompare"
        :title="
          ui.canCompare
            ? shortcut('Compare available models', 'C')
            : 'At least two supported models are needed.'
        "
        @click="ui.compare = !ui.compare"
      >
        <Layers />Compare
      </button>
    </div>
    <div class="options" :class="{ trial: !!ui.trial }">
      <div
        v-for="card in cards"
        :key="card.model"
        class="model"
        :style="{ '--series': modelColors[card.model] }"
      >
        <button
          class="choice"
          :aria-label="modelLabels[card.model]"
          :aria-pressed="card.model === ui.current"
          :title="card.reason ?? undefined"
          :aria-description="describe(card)"
          :disabled="
            !!card.reason || !card.solution || (card.model === 'thermal' && ui.thermalUnapplied)
          "
          @click="ui.activate(card.model)"
        >
          <span class="name"
            >{{ modelLabels[card.model]
            }}<small v-if="card.solution?.photometry.id === 'camo'">CAMO</small
            ><small v-else-if="ui.applied && card.model === 'experiment'" class="sky-label">{{
              ui.appliedMatch ? 'Applied' : 'Preview'
            }}</small>
            <small v-else-if="matchesSky(card.model)" class="sky-label" title="Observation model"
              >Sky</small
            ></span
          >
          <span class="value ui-number">{{ card.reading }}</span>
        </button>
        <button
          class="at"
          :aria-label="'Jump to ' + card.model + ' emission peak'"
          :title="card.reason ?? undefined"
          :aria-description="describe(card, true)"
          :disabled="
            !card.solution?.light.peak || (card.model === 'thermal' && ui.thermalUnapplied)
          "
          @click="emit('peak', card.model)"
        >
          Emission peak
          <span>{{ peakTime(card) }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.model-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  color: var(--sub);
  margin-bottom: var(--space-2);
}
.model-head button {
  font-size: var(--size-body);
  min-height: 32px;
  padding: 5px;
}
.model-head strong {
  font-weight: 500;
}
.model-head button:not([aria-pressed='true']) {
  border-color: var(--thin);
}
.picker:not(.comparing) .choice[aria-pressed='false'] .name,
.picker:not(.comparing) .choice[aria-pressed='false'] + .at span {
  color: var(--secondary);
}
.picker:not(.comparing) .choice[aria-pressed='false'] .name::before {
  border-color: var(--muted);
}
.model-head button svg {
  width: 14px;
  height: 14px;
}
.options {
  display: grid;
  gap: 5px;
}
.model {
  display: flex;
  align-items: stretch;
  gap: var(--space-1);
}
.model .choice {
  min-width: 0;
  flex: 1;
  align-items: flex-start;
  flex-direction: column;
  padding: 7px 9px;
  gap: 3px;
  text-align: left;
}
.model .choice[aria-pressed='true'] {
  color: var(--text);
  border-color: color-mix(in srgb, var(--series) 46%, transparent);
  background: color-mix(in srgb, var(--series) 10%, transparent);
}
.name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  font-size: var(--size-body);
  font-weight: 500;
}
.name .sky-label {
  color: var(--series);
  font-size: var(--size-axis);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.name:before {
  content: '';
  border-top: 2px solid var(--series);
  width: 15px;
}
.model:nth-child(2) .name:before {
  border-top-style: dashed;
}
.model:nth-child(3) .name:before {
  border-top-style: dotted;
}
.model:nth-child(4) .name:before {
  border-top-style: double;
  border-width: 3px;
}
.value {
  color: var(--sub);
  margin-left: 22px;
  font-size: var(--size-note);
  white-space: normal;
  overflow-wrap: anywhere;
}
.choice[aria-pressed='true'] .value {
  color: var(--text);
}
.model .at {
  flex-direction: column;
  background: #ffffff08;
  color: var(--sub);
  min-width: 92px;
  font-size: var(--size-note);
  gap: 1px;
  padding: 5px;
}
.at span {
  color: var(--series);
}
.model .choice:not([aria-pressed='true']) {
  background: transparent;
}
.model button:enabled:not([aria-pressed='true']):hover,
.model-head button:enabled:hover {
  background: var(--hover);
}
.name small {
  font-size: var(--size-axis);
  color: var(--sub);
}
@media (max-height: 820px) {
  .model .choice {
    padding: 5px 7px;
    gap: 1px;
  }
  .model-head {
    margin-bottom: 3px;
  }
  .options {
    gap: 3px;
  }
}
@media (max-width: 760px) and (orientation: portrait), (max-width: 439px) {
  .picker:not(.embedded, .fallback) .model-head,
  .picker:not(.embedded) .model-head button {
    display: none;
  }
  .picker.fallback:not(.embedded) .model-head {
    font-size: var(--size-note);
    margin-bottom: var(--space-1);
  }
  .embedded .model .at {
    min-height: var(--control-height);
  }
  .options {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-1);
  }
  .options.trial {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .model {
    flex-direction: column;
    border: 1px solid var(--hover);
    border-radius: 10px;
    gap: 0;
  }
  .model .choice {
    padding: 5px 1px;
    align-items: center;
    min-height: 46px;
  }
  .model .name {
    font-size: var(--size-note);
    gap: var(--space-1);
    justify-content: center;
  }
  .name:before {
    width: 10px;
  }
  .value {
    margin: 0;
    font-size: var(--size-axis);
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .model .at {
    min-width: 0;
    border-top: 1px solid var(--line);
    border-radius: 0 0 var(--radius-control) var(--radius-control);
    font-size: var(--size-note);
    line-height: 1.1;
    gap: 0;
    min-height: 30px;
    padding: 1px 0;
  }
  .options.trial .at {
    font-size: var(--size-axis);
  }
  .trial .name {
    gap: 1px 3px;
  }
  .trial .name:before {
    display: none;
  }
}
@media (max-width: 479px) and (orientation: portrait) {
  .trial .name {
    font-size: var(--size-axis);
  }
}
@media (max-width: 369px) {
  .trial .name {
    font-size: var(--size-axis);
  }
  .model .at {
    font-size: var(--size-axis);
  }
}
@media (max-height: 665px) and (orientation: portrait) {
  .model .choice {
    min-height: 39px;
    padding: 2px;
  }
  .model .at {
    min-height: 24px;
  }
}
@media (max-height: 555px) and (orientation: landscape) and (min-width: 440px) {
  .model .choice {
    padding: 3px 6px;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px;
    min-height: 30px;
  }
  .model .name {
    gap: 3px;
  }
  .model .name,
  .value {
    font-size: var(--size-axis);
    margin: 0;
  }
  .name:before {
    display: none;
  }
  .model .at {
    min-width: 76px;
    font-size: var(--size-axis);
    line-height: 1.05;
    gap: 0;
    padding: 1px;
  }
  .model .at span {
    font-size: var(--size-note);
  }
  .model-head button {
    font-size: var(--size-axis);
    min-height: 24px;
    padding: 2px 5px;
  }
}

@media (min-width: 761px) and (max-height: 700px) {
  .picker:has(.trial) .choice {
    padding-block: 3px;
  }
  .picker:has(.trial) .at {
    padding-block: 2px;
  }
  .picker:has(.trial) .model-head {
    margin-block: 0;
    padding-block: 1px;
  }
}
@media (min-width: 440px) and (max-height: 350px) {
  .model .choice,
  .model .at {
    min-height: 24px;
  }
  .model-head {
    margin: 0;
    padding-block: 0;
  }
}
@media (orientation: landscape) and (max-height: 415px) and (min-width: 440px) {
  .picker .model-head {
    margin: 0;
    padding: 0;
    border: 0;
  }
  .model .choice {
    padding: 1px 3px;
    min-height: 25px;
    gap: 2px;
  }
  .model .at span {
    font-size: var(--size-axis);
  }
  .model-head button {
    padding: 1px 4px;
    font-size: var(--size-axis);
  }
  .model-head {
    font-size: var(--size-note);
    gap: var(--space-1);
  }
  .model-head button:last-child svg {
    display: none;
  }
  .model .at {
    min-height: 24px;
  }
  .picker:has(.trial) .choice,
  .picker:has(.trial) .at {
    min-height: 20px;
  }
}
@media (orientation: landscape) and (min-width: 440px) and (max-width: 565px) {
  .picker:not(.embedded) .model .value {
    display: none;
  }
}
/* At high magnification a single row of choices can exceed the visible
   space below the editor handle. Pair each model with its peak instead. */
@media (max-width: 439px) and (max-height: 500px) {
  .embedded .options {
    grid-template-columns: 1fr;
  }
  .embedded .model {
    flex-direction: row;
  }
  .embedded .model .choice {
    padding-block: 2px;
  }
  .embedded .model .at {
    width: 44%;
    border-top: none;
    border-inline-start: 1px solid var(--line);
    border-radius: 0 var(--radius-control) var(--radius-control) 0;
  }
}
</style>
