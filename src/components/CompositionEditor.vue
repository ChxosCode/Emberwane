<script setup lang="ts">
import { quantity } from '../observer/controlSemantics'
import ValidatedNumber from './ValidatedNumber.vue'
import { computed } from 'vue'
import {
  elementColors,
  elementNames,
  elementValues,
  metals,
  showValue,
  symbols,
  type Metal,
} from '../observer/elementPlot'
import { ChartSpline } from '@lucide/vue'
import { swatch } from '../simulation/emission'
import { metricMass } from '../observer/breakup'
import type { FlightInspection } from '../observer/useFlightInspection'
import { compositionProfiles, type CompositionSettings } from '../simulation/composition'

const { inspection: ui } = defineProps<{ inspection: FlightInspection }>()
const emit = defineEmits<{ plot: [] }>()
// Use the same selected component and cursor as the element graph. The mass
// controls always apply to the incoming body, even when probing one branch.
const lines = computed(() => {
  if (!ui.inventory || !ui.materialEmission || !ui.subject) return null
  return elementValues(
    {
      inventory: ui.inventory,
      light: ui.materialEmission,
      solution: ui.subject,
      branchId: ui.componentId,
      metric: 'signal',
    },
    ui.utcMs,
  )
})
const mixtureColor = computed(() =>
  ui.subject?.sampleMotion(ui.utcMs)?.intensity && ui.materialEmission
    ? swatch(ui.materialEmission.colorAt(ui.utcMs, ui.componentId))
    : null,
)
function plotLines() {
  ui.chooseElements('signal')
  emit('plot')
}
const settings = computed(() => ui.compositionSettings)
const profile = computed(
  () =>
    Object.entries(compositionProfiles).find(([, p]) =>
      metals.every((key) => p.fractions[key] === settings.value.fractions[key]),
    )?.[0] ?? 'custom',
)
const total = computed(() => ui.thermal!.entry.massMg)
const percent = (v: number) => Number((100 * v).toPrecision(10))
function update(patch: Partial<CompositionSettings>) {
  ui.compositionSettings = { ...settings.value, ...patch }
  ui.setSource(true)
}
function select(event: Event) {
  const node = event.target as HTMLSelectElement
  const preset = compositionProfiles[node.value as keyof typeof compositionProfiles]
  // Abundance and volatility are independent controls.
  update({ fractions: preset.fractions })
}
function editFraction(key: Metal, value: number) {
  const old = settings.value.fractions
  const next = { ...old, [key]: value / 100 }
  const remainder = 1 - (next.sodium + next.magnesium + next.iron)
  update({ fractions: { ...next, other: Math.max(0, remainder) } })
}
function preference(key: Metal, value: number) {
  update({ preferences: { ...settings.value.preferences, [key]: value } })
}
function preset(k: number) {
  update({ preferences: { ...compositionProfiles.ci.preferences, sodium: k } })
}
function slider(key: Metal, e: Event) {
  // A quadratic track leaves room to edit trace amounts below 1%.
  const old = settings.value.fractions
  const x = (e.target as HTMLInputElement).valueAsNumber / 1000
  const available = old[key] + old.other
  const value = Math.min(available, Number((available * x * x).toFixed(8)))
  update({ fractions: { ...old, [key]: value, other: available - value } })
}
const scale = (key: Metal) => {
  const { fractions: f } = settings.value
  return f[key] === 0 ? 0 : Math.sqrt(f[key] / (f[key] + f.other))
}
</script>

<template>
  <div class="editor">
    <p v-if="ui.emissionSettings.lines === 0" role="status">
      Line contribution is 0%. To see color from this mixture, choose Material composition in
      Spectrum and raise the Line limit.
    </p>
    <label class="profile"
      >Mixture
      <select
        aria-label="Mixture"
        aria-description="Composition preset"
        :value="profile"
        @change="select"
      >
        <option disabled value="custom">Custom composition</option>
        <option value="ci">CI chondrite analogue</option>
        <option value="depleted">Sodium depleted · 0.1× CI</option>
        <option value="enriched">Sodium enriched · 4× CI</option>
      </select>
    </label>
    <table aria-label="Composition and relative line emission">
      <thead>
        <tr>
          <th>Element</th>
          <th>Entry mass</th>
          <th>Lines · relative</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="key in metals" :key="key">
          <th scope="row">
            <i :style="{ background: elementColors[key] }"></i>{{ elementNames[key] }}
          </th>
          <td class="ui-number">{{ percent(settings.fractions[key]) }}%</td>
          <td class="ui-number" :data-testid="'line-' + key">
            {{ showValue(lines?.[key] ?? null) }}
          </td>
        </tr>
      </tbody>
    </table>
    <div class="tint">
      <i
        :class="{ absent: !mixtureColor }"
        :style="{ backgroundColor: mixtureColor ?? undefined }"
      ></i>
      <span>{{ ui.spectral && ui.useMaterial ? 'Emission color' : 'Mixture preview' }}</span>
      <span class="ui-number" data-testid="mixture-color">{{ mixtureColor ?? '—' }}</span>
    </div>
    <p v-if="ui.componentId">Line strengths follow this track. Edits change the whole meteor.</p>
    <p v-else-if="!ui.spectral || !ui.useMaterial">
      Editing the mixture switches the meteor to material-based spectral color.
    </p>
    <button type="button" class="plot-lines" @click="plotLines">
      <ChartSpline :size="15" />Plot line emission
    </button>
    <div class="section">
      <strong>Mass at entry</strong><span>{{ metricMass(total / 1e6) }} total</span>
    </div>
    <div
      v-for="key in metals"
      :key="key"
      class="row mass"
      :style="{ '--tone': elementColors[key] }"
    >
      <b>{{ symbols[key] }}</b>
      <input
        type="range"
        min="0"
        max="1000"
        :value="1000 * scale(key)"
        :style="{ '--level': 100 * scale(key) + '%' }"
        :disabled="settings.fractions[key] + settings.fractions.other === 0"
        :aria-label="elementNames[key] + ' abundance slider'"
        :aria-valuetext="quantity(percent(settings.fractions[key]), '%')"
        @input="slider(key, $event)"
      />
      <ValidatedNumber
        draft-scope="investigation"
        draft-editor="composition"
        :draft-field="'fractions.' + key"
        embedded
        :name="elementNames[key] + ' mass (%)'"
        :min="0"
        :max="percent(settings.fractions[key] + settings.fractions.other)"
        unit="%"
        :value="percent(settings.fractions[key])"
        @commit="editFraction(key, $event)"
      />
      <span class="amount ui-number">{{ metricMass(ui.inventory!.initialMg[key] / 1e6) }}</span>
    </div>
    <div class="balance">
      <span>Other material</span>
      <span class="ui-number" data-testid="balance">{{ percent(settings.fractions.other) }}%</span>
      <span class="amount ui-number">{{ metricMass(ui.inventory!.initialMg.other / 1e6) }}</span>
    </div>

    <div class="section preference">
      <strong>Release preference</strong>
      <div class="quick ui-segments">
        <button
          v-for="k in [1, 4]"
          :key="k"
          :aria-pressed="
            settings.preferences.sodium === k &&
            settings.preferences.magnesium === 1 &&
            settings.preferences.iron === 1
          "
          @click="preset(k)"
        >
          {{ k === 1 ? 'Uniform' : 'Na 4×' }}
        </button>
      </div>
    </div>
    <div v-for="key in metals" :key="key" class="row" :style="{ '--tone': elementColors[key] }">
      <b>{{ symbols[key] }}</b>
      <input
        type="range"
        min="0.5"
        max="6"
        step="0.05"
        :value="settings.preferences[key]"
        :style="{ '--level': (100 * (settings.preferences[key] - 0.5)) / 5.5 + '%' }"
        :aria-label="elementNames[key] + ' preference slider'"
        :aria-valuetext="quantity(settings.preferences[key], '×')"
        @input="preference(key, ($event.target as HTMLInputElement).valueAsNumber)"
      />
      <ValidatedNumber
        draft-scope="investigation"
        draft-editor="composition"
        :draft-field="'preferences.' + key"
        embedded
        :name="elementNames[key] + ' release preference'"
        :min="0.5"
        :max="6"
        unit="×"
        :value="settings.preferences[key]"
        @commit="preference(key, $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.editor {
  container-type: inline-size;
}
table {
  width: 100%;
  border-collapse: collapse;
  text-align: right;
  font-size: var(--size-note);
}
th,
td {
  padding: 7px 0;
  border-bottom: 1px solid var(--line);
  font-weight: 500;
}
thead th {
  color: var(--secondary);
  font-size: var(--size-axis);
}
th:first-child {
  text-align: left;
}
th i {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  margin-right: 6px;
  vertical-align: 2px;
}
.tint {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-block: var(--space-2);
  font-size: var(--size-note);
  color: var(--secondary);
}
.tint .ui-number {
  margin-left: auto;
  color: var(--text);
}
.tint i {
  width: 28px;
  height: 18px;
  border-radius: 3px;
}
.tint .absent {
  background: repeating-linear-gradient(135deg, transparent 0 4px, var(--line) 4px 8px);
}
@media (forced-colors: active) {
  .tint i:not(.absent) {
    forced-color-adjust: none;
    border: 1px solid CanvasText;
  }
}
.plot-lines {
  width: 100%;
  margin-block: var(--space-2) var(--space-3);
}
@container (max-width:290px) {
  table {
    font-size: var(--size-axis);
    table-layout: fixed;
  }
  th,
  td {
    overflow-wrap: anywhere;
  }
  th i {
    display: none;
  }
}
.profile,
.section,
.balance {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}
select {
  flex: 1;
}
.profile {
  gap: var(--space-3);
  margin-bottom: var(--space-2);
}
.section,
.balance,
p {
  font-size: var(--size-note);
  color: var(--secondary);
}
.section {
  margin-bottom: var(--space-1);
  flex-wrap: wrap;
}
.section strong {
  color: var(--text);
  font-weight: 550;
  font-size: var(--size-section);
}
.quick button {
  flex: auto;
  font-size: var(--size-note);
}
.row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 78px;
  align-items: center;
  gap: var(--space-2);
  margin-block: var(--space-1);
}
.mass {
  grid-template-columns: 24px minmax(0, 1fr) 98px 11ch;
}
.row b {
  font-weight: 500;
  color: var(--tone);
}
input[type='range'] {
  width: 100%;
  min-width: 0;
  height: var(--control-height);
  --accent: var(--tone);
}
.amount {
  font-size: var(--size-note);
  text-align: right;
  color: var(--text);
  overflow-wrap: anywhere;
}
.balance {
  margin: var(--space-1) 0 var(--space-2);
  flex-wrap: wrap;
}
.balance span:first-child {
  margin-right: auto;
}
.balance .amount {
  min-width: 10ch;
}
.preference {
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
p {
  line-height: 1.45;
  margin-top: var(--space-1);
}
@container (max-width: 300px) {
  .mass {
    grid-template-columns: 22px minmax(0, 1fr) 88px 76px;
    gap: var(--space-1);
  }
}
@container (max-width: 247px) {
  .mass {
    grid-template-columns: 22px minmax(0, 1fr) 88px;
  }
  .mass .amount {
    grid-column: 2 / -1;
  }
}
@media (pointer: coarse) {
  .quick button {
    min-height: var(--control-height);
  }
}
</style>
