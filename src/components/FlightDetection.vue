<script setup lang="ts">
import type { FlightVisibility } from '../observer/flightVisibility'
import { fieldDirection } from '../observer/activityReadings'

defineProps<{ visibility: FlightVisibility; azimuth: number }>()
</script>

<template>
  <div class="detection" role="group" aria-label="Whole flight visibility">
    <strong>Whole flight · detection</strong>
    <dl class="ui-readings">
      <dt>Watching best path</dt>
      <dd data-testid="detect">{{ visibility.chance }}</dd>
      <dt>Reference field chance</dt>
      <dd data-testid="field-chance">{{ visibility.fieldChance }}</dd>
      <dt>Simulated observer</dt>
      <dd data-testid="reference">{{ visibility.reference }}</dd>
    </dl>
    <p>Fixed field · {{ fieldDirection(azimuth) }}</p>
    <p>{{ visibility.description }}</p>
  </div>
</template>

<style scoped>
.detection {
  border-top: 1px solid var(--line);
  margin-block: var(--space-3);
  padding-top: var(--space-3);
  color: var(--text);
  font-size: var(--size-body);
}
strong {
  font-weight: 550;
}
dl {
  margin-block: var(--space-2);
}
p {
  margin: var(--space-1) 0 0;
  font-size: var(--size-note);
  line-height: 1.4;
}
</style>
