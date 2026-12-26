<script setup lang="ts">
import { decimal } from '../observer/measurements'
import { computed } from 'vue'
import type { Recovery } from '../observer/useRecovery'
import { ageLabel, eyeValue, signed } from '../observer/recoveryPlot'
const props = defineProps<{ study: Recovery }>()
const s = props.study
const v = computed(() => s.state!)
const stars = computed(() => s.readings!)
const hist = computed(() => s.history!)
</script>
<template>
  <div class="eye-data study-data">
    <div class="label study-label">Sensitivity loss · mag</div>
    <div class="current study-value ui-number" data-testid="eye-deficit">
      {{ eyeValue(v.deficitMag, 4) }}
    </div>
    <dl class="ui-readings">
      <dt class="fast">Fast</dt>
      <dd>{{ eyeValue(v.fastMag) }}</dd>
      <dt class="slow">Slow</dt>
      <dd>{{ eyeValue(v.slowMag) }}</dd>
      <dt>Peak sensitivity loss</dt>
      <dd>{{ eyeValue(hist.peakDeficitMag, 4) }}</dd>
      <dt>Within 0.05 mag</dt>
      <dd data-testid="eye-recovered">
        {{ hist.recoveredMs === null ? 'Throughout' : ageLabel(hist.recoveredMs - hist.endMs) }}
      </dd>
    </dl>
    <div class="label study-label">Stellar limit at gaze · mag</div>
    <dl class="ui-readings">
      <dt>Baseline</dt>
      <dd>{{ signed(v.baselineLimitMag) }}</dd>
      <dt>With contrast loss</dt>
      <dd>{{ signed(v.contrastLimitMag) }}</dd>
      <dt>Effective</dt>
      <dd data-testid="eye-limit">{{ signed(v.effectiveLimitMag) }}</dd>
    </dl>
    <div class="label study-label">
      Catalog · 52.5° radius{{ s.environment?.clouds ? ' · 250 ms weather estimate' : '' }}
    </div>
    <dl class="ui-readings">
      <dt>Above threshold</dt>
      <dd data-testid="eye-count">
        {{ decimal(stars.visibleCount) }} / {{ decimal(stars.inFieldCount) }}
      </dd>
      <dt>Baseline</dt>
      <dd>{{ decimal(stars.baselineCount) }}</dd>
      <dt>Contrast alone</dt>
      <dd>{{ decimal(stars.contrastCount) }}</dd>
      <dt>Lost from baseline</dt>
      <dd>{{ decimal(stars.lostCount) }}</dd>
    </dl>
    <p class="metrics-hint">Catalog through V +6.5 · Model estimates</p>
  </div>
</template>
<style scoped>
.fast {
  color: #ffb568;
}
.slow {
  color: #93afff;
}
@media (max-height: 775px) {
  .readout .metrics-hint {
    display: none;
  }
}
</style>
