<script setup lang="ts">
import { computed } from 'vue'
import { Crosshair } from '@lucide/vue'
import { flightSubject } from '../observer/flightReadings'
import { decimal, magnitude, significant, standalone } from '../observer/measurements'
import { modelLabels } from '../observer/plot'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { FlightSolution, Model } from '../simulation/solutions'

const { ui, readMagnitude } = defineProps<{
  ui: FlightInspection
  readMagnitude: (solution: FlightSolution) => number | null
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
const before = computed(() => baseline.value && readMagnitude(baseline.value))
const after = computed(() =>
  result.value === baseline.value ? before.value : result.value && readMagnitude(result.value),
)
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
</script>

<template>
  <section v-if="result && subject" class="impact" aria-label="Experiment results">
    <div class="change" :title="'Brightest received over the whole flight · ' + source">
      <span class="ui-sr-only"
        >Brightest received over the whole flight. {{ source
        }}{{ change ? ' to trial' : '' }}.</span
      >
      <template v-if="after != null">
        <span>
          <strong>{{
            change ?? (ui.trial && !ui.appliedMatch ? 'Brightest received' : source + ' prediction')
          }}</strong>
          <small v-if="change"> vs {{ source }}</small>
        </span>
        <span class="number">
          <template v-if="change">{{ magnitude(before) }} → </template>{{ magnitude(after) }} mag
        </span>
      </template>
      <template v-else-if="!result.light.peak">This meteor produces no visible light.</template>
      <template v-else>The horizon or terrain hides this meteor.</template>
    </div>
    <small v-if="ui.current !== model"
      >Showing {{ modelLabels[model] }} · Sky shows {{ modelLabels[ui.current] }}</small
    >
    <small v-else-if="ui.selectedBranch">Power and peak · {{ flightSubject(ui) }}</small>
    <div class="comparison">
      <div class="cursor">
        <small>At cursor</small>
        <b class="number">{{ power }}</b>
        <time class="number">+{{ elapsed(ui.utcMs) }}</time>
      </div>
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
    </div>
  </section>
</template>

<style scoped>
.impact {
  padding-block: 9px 10px;
  border-block: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.change,
.comparison {
  display: flex;
  gap: 5px 10px;
  justify-content: space-between;
  align-items: center;
}
.change {
  flex-wrap: wrap;
  margin-bottom: 7px;
}
strong {
  color: #98e2c1;
  font-weight: 600;
}
.comparison {
  margin-top: 4px;
}
.cursor,
.seek span {
  display: grid;
  min-width: 0;
  gap: 4px;
}
.cursor {
  flex: 0 0 25%;
}
small,
.cursor time {
  color: var(--secondary);
  font-size: var(--size-axis);
}
.number {
  font: 500 var(--size-note)/1.25 var(--font-mono);
}
.cursor b {
  font-size: var(--size-title);
  font-weight: 600;
}
.seek {
  min-width: 0;
  flex: 1;
  padding: 9px 10px;
  justify-content: space-between;
  text-align: left;
}
.seek span + span {
  text-align: right;
}
.seek svg {
  flex: none;
}
@container (max-width: 340px) {
  .comparison {
    gap: 6px;
  }
  .seek {
    padding: 8px 5px;
  }
  .seek svg {
    display: none;
  }
  .cursor b {
    font-size: var(--size-body);
  }
}
@container (max-width: 264px) {
  .seek {
    display: grid;
    gap: 3px;
    flex: 1 1 auto;
  }
  .seek span + span {
    text-align: left;
  }
  .cursor {
    flex-basis: 40%;
  }
}
</style>
