<script setup lang="ts">
import { computed } from 'vue'
import MeteorApply from './MeteorApply.vue'
import { Crosshair } from '@lucide/vue'
import { flightSubject } from '../observer/flightReadings'
import { decimal, magnitude, significant, standalone } from '../observer/measurements'
import { modelLabels } from '../observer/plot'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { FlightSolution, Model } from '../simulation/solutions'
import type { Sighting } from '../simulation/visibility/sightings'

const { ui, readReceived, receivedMag } = defineProps<{
  ui: FlightInspection
  receivedMag: number | null
  readReceived: (solution: FlightSolution) => Pick<Sighting, 'receivedMag' | 'receivedMs'> | null
}>()
const emit = defineEmits<{ peak: [model: Model] }>()

// Compare with Thermal or the applied version on re-edit. The shower may use
// a different model. Never compare against a superseded Thermal calculation.
const baseline = computed(
  () =>
    ui.applied?.solution ??
    (!ui.thermalUnapplied ? ui.solutions.find((s) => s.model === 'thermal') : undefined),
)
const model = computed(() => (ui.trial ? 'experiment' : 'thermal'))
const result = computed(() => {
  if (!ui.trial) return baseline.value
  return ui.trialStatus === 'ready' ? ui.solutions.find((s) => s.model === 'experiment') : undefined
})
// Received light depends on the whole flight and site. Keep both assessments
// independent of the moving cursor and the selected fragmentation branch.
const reference = computed(() => baseline.value && readReceived(baseline.value))
const received = computed(() =>
  result.value === baseline.value ? reference.value : result.value && readReceived(result.value),
)
const before = computed(() => reference.value?.receivedMag)
const after = computed(() => received.value?.receivedMag)
const source = computed(() => (ui.applied ? 'Applied meteor' : 'Thermal'))
const change = computed(() => {
  const a = before.value
  const b = after.value
  if (!ui.trial || ui.appliedMatch || a == null || b == null) return null
  const delta = a - b
  const ratio = 10 ** (Math.abs(delta) / 2.5)
  return Math.abs(delta) < 0.01
    ? 'Similar brightness'
    : significant(ratio, 3) + '× ' + (delta > 0 ? 'brighter here' : 'fainter here')
})
// Match the target used by jumpPeak, including an explicitly selected branch.
const subject = computed(() => (ui.current === model.value ? ui.subject : result.value))
const power = computed(() => {
  const sample = subject.value?.sample(ui.utcMs)
  if (sample) return standalone(sample.opticalW, 'W', 0)
  // A transfer is exclusive. The daughters own the exact breakup instant.
  return ui.utcMs >= (subject.value?.endMs ?? Infinity) ? 'Ended' : 'Not started'
})
const offset = computed(() => {
  if (!subject.value?.light.peak) return ''
  const delta = subject.value.peakMs - ui.utcMs
  if (delta === 0) return 'At cursor'
  return decimal(Math.abs(delta), 1) + ' ms ' + (delta > 0 ? 'ahead' : 'ago')
})
const elapsed = (time: number) => ((time - ui.start) / 1000).toFixed(3) + ' s'
const receivedAt = computed(
  () => received.value && 'Peak received at ' + elapsed(received.value.receivedMs) + ' after entry',
)
</script>

<template>
  <section v-if="result && subject" class="impact" aria-label="Experiment results">
    <div class="change" v-if="after != null" :title="receivedAt || undefined">
      <b>Peak received · whole flight</b>
      <span class="number">
        <template v-if="change">{{ magnitude(before) }} → </template>{{ magnitude(after) }} mag
      </span>
      <span class="ui-sr-only">{{ receivedAt }}</span>
    </div>
    <div v-if="after != null" class="change">
      <strong v-if="change">{{ change }}</strong>
      <small v-if="change">{{ source }} → Trial</small>
      <small v-else-if="ui.trial && !ui.appliedMatch"
        >Trial · No visible {{ source }} baseline</small
      >
      <small v-else>{{ source }} prediction</small>
    </div>
    <p v-else-if="!result.light.peak">This meteor produces no visible light.</p>
    <p v-else>The horizon or terrain hides this meteor.</p>
    <small v-if="ui.current !== model">
      Showing {{ modelLabels[model] }} · Sky shows {{ modelLabels[ui.current] }}
    </small>
    <small v-else-if="ui.selectedBranch">Cursor and emission peak · {{ flightSubject(ui) }}</small>
    <div class="cursor">
      <small>At cursor</small>
      <b class="number">{{ power }}</b>
      <time class="number">+{{ elapsed(ui.utcMs) }}</time>
      <span v-if="ui.current === model" class="number" title="Received at cursor">
        <small>Received</small> {{ magnitude(receivedMag) }} mag
      </span>
    </div>
    <div class="comparison">
      <button
        class="seek"
        :aria-label="'Jump to ' + model + ' emission peak'"
        :aria-description="
          subject.light.peak
            ? standalone(subject.light.peak.opticalW, 'W', 0) +
              ' at ' +
              elapsed(subject.peakMs) +
              ' after entry · ' +
              offset
            : 'No emission peak'
        "
        :disabled="!subject.light.peak"
        @click="emit('peak', model)"
      >
        <span>
          <small>Emission peak</small>
          <b class="number">{{
            subject.light.peak ? standalone(subject.light.peak.opticalW, 'W', 0) : '—'
          }}</b>
        </span>
        <span v-if="subject.light.peak">
          <time class="number">{{ elapsed(subject.peakMs) }}</time>
          <small class="number">{{ offset }}</small>
        </span>
        <Crosshair :size="16" aria-hidden="true" />
      </button>
      <MeteorApply :ui="ui" :draft="false" />
    </div>
  </section>
  <MeteorApply v-else :ui="ui" :draft="false" />
</template>

<style scoped>
.impact {
  padding-block: 6px;
  border-block: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.change,
.cursor,
.comparison {
  display: flex;
  gap: 3px 8px;
  align-items: center;
  flex-wrap: wrap;
  font-size: var(--size-note);
}
.change {
  justify-content: space-between;
}
strong {
  color: var(--mint);
  font-weight: 550;
}
.cursor {
  margin-block: 5px;
}
.cursor time {
  margin-right: auto;
}
.cursor small {
  font-family: var(--font-ui);
}
small,
.cursor time {
  color: var(--secondary);
  font-size: var(--size-note);
}
.number {
  font: 500 var(--size-note)/1.25 var(--font-mono);
}
.seek {
  min-width: 0;
  flex: 1 1 205px;
  padding: 5px 8px;
  justify-content: space-between;
  text-align: left;
}
.seek span {
  display: grid;
  min-width: 0;
  gap: 2px;
}
.seek span + span {
  text-align: right;
}
.seek svg {
  flex: none;
}
@container (max-width: 370px) {
  .cursor {
    column-gap: 5px;
  }
  .comparison {
    gap: 6px;
  }
  .seek {
    flex-basis: 165px;
    padding-inline: 5px;
  }
  .seek svg {
    display: none;
  }
  .comparison button[aria-haspopup='dialog'] {
    max-width: 128px;
    padding-inline: 5px;
  }
}
@container (max-width: 300px) {
  .comparison button[aria-haspopup='dialog'] {
    max-width: none;
  }
  .comparison button {
    flex-basis: 100%;
  }
  .cursor time {
    order: 3;
  }
}
</style>
