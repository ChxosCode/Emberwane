<script setup lang="ts">
import { useShortcutTitle } from '../observer/shortcuts'
import { Check, Crosshair, Layers } from '@lucide/vue'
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
} = defineProps<{
  inspection: FlightInspection
  cards: readonly Card[]
  quantity: ReturnType<typeof cardQuantity>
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
  <div class="picker">
    <table aria-label="Flight model">
      <colgroup>
        <col />
        <col class="peak-column" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">
            <div class="columns">
              Model
              <span>{{
                quantity.metric === 'power' && !quantity.fallback ? 'At cursor' : quantity.label
              }}</span>
            </div>
          </th>
          <th scope="col">Jump to peak</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="card in cards"
          :key="card.model"
          class="model"
          :style="{ '--series': modelColors[card.model] }"
        >
          <td>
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
              <span class="name">
                <span :class="['key', card.model]" aria-hidden="true"></span>
                {{ modelLabels[card.model] }}
                <Check v-if="card.model === ui.current" :size="14" aria-hidden="true" />
                <small v-if="card.solution?.photometry.id === 'camo'">CAMO</small>
                <small v-else-if="ui.applied && card.model === 'experiment'">{{
                  ui.appliedMatch ? 'Applied' : 'Preview'
                }}</small>
                <small v-else-if="matchesSky(card.model)" title="Observation model">Sky</small>
              </span>
              <span class="value">{{ card.reading }}</span>
            </button>
          </td>
          <td>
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
              <Crosshair :size="15" aria-hidden="true" />
              <span>{{ peakTime(card) }}</span>
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <div class="model-head">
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
        <Layers :size="16" aria-hidden="true" />Compare
        <span v-if="ui.compare" class="dot" aria-hidden="true"></span>
      </button>
      <time>{{ new Date(ui.utcMs).toISOString().slice(11, 23) }} UTC</time>
    </div>
  </div>
</template>

<style scoped>
.picker {
  container-type: inline-size;
}
table {
  width: 100%;
  table-layout: fixed;
  border-spacing: 0 5px;
  margin-top: -5px;
}
.peak-column {
  width: 108px;
}
th,
td {
  padding: 0;
}
th {
  color: var(--secondary);
  font-size: var(--size-axis);
  font-weight: 500;
  padding-block: 1px 4px;
  overflow-wrap: anywhere;
}
td + td,
th + th {
  padding-left: 6px;
  text-align: center;
}
.columns,
.choice,
.name,
.model-head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.columns,
.choice,
.model-head {
  justify-content: space-between;
}
.columns {
  padding-inline: 8px;
  text-align: right;
}
.model button {
  width: 100%;
  padding: 6px 8px;
  min-height: max(42px, var(--control-height));
  font-weight: 500;
  overflow-wrap: anywhere;
  white-space: normal;
}
.model .choice:not([aria-pressed='true']):not(:enabled:hover) {
  background: transparent;
}
.name {
  min-width: 0;
  flex-wrap: wrap;
  text-align: left;
  font-weight: 600;
}
.key,
.dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  background: var(--series);
  forced-color-adjust: none;
}
.empirical {
  border-radius: 1px;
}
.classical {
  transform: rotate(45deg);
}
.thermal,
.dot {
  border-radius: 50%;
}
.experiment {
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
}
.dot {
  width: 6px;
  height: 6px;
  background: currentColor;
}
.name small {
  color: var(--secondary);
  font-size: var(--size-axis);
  font-weight: 400;
}
time,
.model .at,
.value {
  font: 500 var(--size-note)/1.35 var(--font-mono);
}
.value {
  text-align: right;
}
.model .at {
  padding-inline: 3px;
  gap: 4px;
}
.model-head {
  margin-top: 6px;
  flex-wrap: wrap;
}
time {
  color: var(--secondary);
}
@container (max-width: 340px) {
  .peak-column {
    width: 100px;
  }
  .model button {
    padding-inline: 4px;
  }
  .columns {
    padding-inline: 4px;
  }
  .choice {
    flex-wrap: wrap;
    row-gap: 2px;
  }
  .value {
    margin-left: auto;
  }
  .model .at {
    min-height: max(48px, var(--control-height));
  }
}
@container (max-width: 265px) {
  .peak-column {
    width: 78px;
  }
  .model .at svg {
    display: none;
  }
}
</style>
