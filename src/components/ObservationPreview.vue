<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { ChevronDown } from '@lucide/vue'
import type { SetupPreview, setupConsequences } from '../observer/setupDraft'
import { activityLabel } from '../observer/activityReadings'

const props = defineProps<{
  preview: SetupPreview | null
  result: ReturnType<typeof setupConsequences>
  radiantLabel: string
  calendarUnavailable: boolean
  seedError: string
  busy: boolean
}>()
defineEmits<{ enable: [] }>()
const id = useId()
const submit = useTemplateRef('submit')
const expanded = ref(false)
const assessment = computed(() => props.preview?.assessment)
const issue = computed(() => (!props.preview ? 'Check your inputs' : props.seedError))
defineExpose({
  focus: () => submit.value?.focus(),
  collapse: () => {
    expanded.value = false
  },
})
</script>

<template>
  <div role="region" aria-label="Observation preview" class="preview">
    <div class="overview">
      <div class="status">
        <div class="headline" :class="{ warning: assessment?.warnings.length, invalid: issue }">
          <!-- Invalid drafts are announced by their field when committed. -->
          <strong v-if="issue" :id="id + '-issue'">{{ issue }}</strong>
          <strong v-else role="status" aria-atomic="true" :id="id + '-issue'">{{
            assessment?.label || 'Meteor flights on'
          }}</strong>
          <span class="advice" v-if="!issue && assessment?.advice">{{ assessment.advice }}</span>
        </div>
        <button
          v-if="preview && !issue && assessment?.layers !== 'flights'"
          type="button"
          class="ui-button enable"
          :disabled="busy"
          @click="$emit('enable')"
        >
          Enable flights
        </button>
      </div>
      <div :id="id + '-start'" class="start">
        <strong v-if="result.start">Starts {{ result.start }}</strong>
        <span v-else>Enter a valid location and UTC start.</span>
        <span v-if="result.start" class="speed">{{ result.playback }}</span>
        <strong v-if="result.warning" class="loss">{{ result.warning }}</strong>
      </div>
    </div>

    <button
      type="button"
      class="ui-button toggle"
      :aria-controls="id + '-details'"
      aria-label="Preview details"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      Details <ChevronDown :size="14" />
    </button>
    <div
      :id="id + '-details'"
      class="details ui-scroll"
      :class="{ expanded }"
      :tabindex="expanded ? 0 : undefined"
      role="group"
      aria-label="Preview details"
    >
      <div v-if="!issue && assessment?.advice" class="compact-advice">{{ assessment.advice }}</div>
      <div v-if="assessment && !issue && assessment.warnings.length > 1" class="warning">
        {{ assessment.warnings.slice(1).join(' · ') }}
      </div>
      <template v-if="preview">
        <div class="readings">
          <span
            >Activity <b>{{ activityLabel(preview.activity) }} of peak</b></span
          >
          <span
            >Sun <b>{{ preview.optics.sky.sun.altitudeDeg.toFixed(1) }}°</b></span
          >
          <span
            >Moon <b>{{ preview.optics.moon.altitudeDeg.toFixed(1) }}°</b></span
          >
        </div>
        <div class="readings">
          <span>{{ radiantLabel }} radiant</span>
          <b v-if="calendarUnavailable">Calendar guide unavailable</b>
          <b v-else-if="!preview.radiant">{{
            preview.activity ? 'Calendar guide unavailable' : '—'
          }}</b>
          <b v-else-if="preview.radiant.altitudeDeg < 0"
            >Below horizon · {{ preview.radiant.altitudeDeg.toFixed(1) }}° ALT</b
          >
          <b v-else
            >{{ preview.radiant.azimuthDeg.toFixed(1) }}° AZ ·
            {{ preview.radiant.altitudeDeg.toFixed(1) }}° ALT</b
          >
        </div>
      </template>
      <div :id="id + '-changes'" class="changes">
        <span v-if="result.current && result.current !== result.start"
          >Now {{ result.current }}.
        </span>
        {{ result.view }} {{ result.replacement }}
      </div>
    </div>
    <button
      ref="submit"
      class="apply ui-primary"
      :disabled="busy"
      type="submit"
      :aria-describedby="id + '-issue ' + id + '-start ' + id + '-changes'"
    >
      {{ result.action }}
    </button>
  </div>
</template>

<style scoped>
.preview {
  display: grid;
  gap: var(--space-2);
  color: var(--secondary);
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
  font-size: var(--size-note);
}
.overview {
  display: contents;
}
.status,
.start,
.readings,
.headline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px var(--space-2);
}
.headline,
.start,
.readings {
  flex-wrap: wrap;
}
.headline {
  color: var(--mint);
  justify-content: flex-start;
}
.advice {
  color: var(--secondary);
}
.start {
  grid-row: 3;
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
}
.start strong,
b {
  font-weight: 500;
  color: var(--text);
}
.start .loss,
.warning {
  color: var(--action);
}
.start .loss {
  flex-basis: 100%;
}
.invalid {
  color: var(--error);
}
.details {
  display: grid;
  gap: 2px;
}
.details.expanded {
  padding-inline-start: var(--space-2);
}
.changes {
  color: var(--muted);
}
.apply {
  width: 100%;
  min-height: var(--target);
}
.toggle,
.compact-advice {
  display: none;
}
.enable {
  color: var(--mint);
  flex-shrink: 0;
  font-size: var(--size-note);
}
@container settings (max-height: 540px) {
  .preview {
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
  }
  .overview {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }
  .start {
    border: none;
    padding: 0;
    justify-content: flex-start;
  }
  .status {
    justify-content: flex-start;
  }
  .advice,
  .details:not(.expanded) {
    display: none;
  }
  .details {
    grid-column: 1/-1;
    grid-row: 2;
    max-height: 32cqh;
    overflow: auto;
    padding-bottom: var(--space-1);
  }
  .compact-advice {
    display: block;
  }
  .toggle {
    display: inline-flex;
    color: var(--mint);
    font-size: var(--size-note);
    gap: 2px;
  }
  .toggle[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }
  .apply {
    grid-column: 3;
    grid-row: 1;
    max-width: 130px;
    line-height: 1.15;
  }
}
@container settings (max-height:540px) and (max-width:450px) {
  .preview {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-1);
  }
  .apply {
    grid-column: 1/-1;
    grid-row: 3;
    max-width: none;
  }
  .status {
    flex-wrap: wrap;
  }
}
@container settings (max-width: 450px) and (max-height: 380px) {
  .details {
    max-height: none;
    overflow: visible;
  }
}
@container settings (min-width: 700px) and (min-height: 280px) {
  .apply {
    width: 195px;
    max-width: none;
  }
  .start {
    column-gap: var(--space-3);
  }
  .headline strong {
    font-size: var(--size-body);
  }
}
@container settings ((max-height: 540px) and (max-width: 380px)) or (max-height: 240px) {
  .toggle {
    width: var(--target);
    font-size: 0;
  }
  .toggle svg {
    width: 18px;
    height: 18px;
  }
}
/* A raised keyboard can leave just 174px for the entire dialog. Keep the
   extra action beside the text so that one full touch field still fits. */
@container settings (max-height:240px) and (min-width:451px) {
  .overview {
    display: grid;
    grid-template-columns: 1fr auto;
  }
  .status {
    display: contents;
  }
  .enable {
    grid-column: 2;
    grid-row: 1/3;
    max-width: 62px;
  }
  .start {
    grid-row: 2;
  }
  .start:has(.loss) .speed {
    display: none;
  }
}
</style>
