<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { ChevronDown, Telescope, TriangleAlert } from '@lucide/vue'
import type { SetupPreview, setupConsequences } from '../observer/setupDraft'
import { activityLabel } from '../observer/activityReadings'

const props = defineProps<{
  preview: SetupPreview | null
  peakLabel: string | null
  result: ReturnType<typeof setupConsequences>
  radiantLabel: string
  calendarUnavailable: boolean
  seedError: string
  busy: boolean
  comet?:
    | {
        name: string
        status: string
        head?: { altitude: string; azimuth: string; contrast: string }
      }
    | undefined
}>()
defineEmits<{ enable: [] }>()
const id = useId()
const expanded = ref(false)
const assessment = computed(() => props.preview?.assessment)
const issue = computed(() => (!props.preview ? 'Check your inputs' : props.seedError))
const warning = computed(
  () => !!issue.value || (props.comet ? !!props.comet.status : !!assessment.value?.warnings.length),
)
const activity = computed(() => (props.preview ? activityLabel(props.preview.activity) : '—'))
defineExpose({
  collapse: () => {
    expanded.value = false
  },
})
</script>

<template>
  <div
    role="region"
    aria-label="Observation preview"
    class="preview"
    :class="{ warning, expanded }"
    :inert="busy"
  >
    <div class="overview">
      <div class="headline">
        <component :is="warning ? TriangleAlert : Telescope" :size="16" aria-hidden="true" />
        <strong v-if="issue" id="setup-issue">{{ issue }}</strong>
        <strong v-else-if="comet" role="status" aria-atomic="true" id="setup-issue">
          {{ comet.name }} · {{ comet.status || comet.head?.altitude + ' ALT' }}
        </strong>
        <strong v-else role="status" aria-atomic="true" id="setup-issue">
          {{ assessment?.label || 'Meteor flights on' }}
          <span
            v-if="assessment?.season === 'inactive' && assessment.layers === 'flights' && peakLabel"
            class="peak-date"
          >
            · Peak {{ peakLabel }}
          </span>
        </strong>
        <button
          v-if="preview && !comet && !issue && assessment?.layers !== 'flights'"
          type="button"
          class="ui-button enable"
          @click="$emit('enable')"
        >
          Enable flights
        </button>
      </div>
      <div v-if="preview" class="values">
        <span v-if="comet"
          >Head azimuth<strong>{{ comet.head?.azimuth ?? '—' }}</strong></span
        >
        <span v-else
          >Activity<strong>{{ activity }}<span class="ui-sr-only"> of peak</span></strong></span
        >
        <span v-if="comet"
          >Contrast<strong class="contrast">{{ comet.head?.contrast ?? '—' }}</strong></span
        >
        <span v-else
          >Radiant<strong>{{
            preview.radiant ? preview.radiant.altitudeDeg.toFixed(1) + '°' : '—'
          }}</strong></span
        >
        <span
          >Sun<strong>{{ preview.optics.sky.sun.altitudeDeg.toFixed(1) }}°</strong></span
        >
        <span
          >Moon<strong>{{ preview.optics.moon.altitudeDeg.toFixed(1) }}°</strong></span
        >
      </div>
      <button
        type="button"
        class="ui-icon toggle"
        aria-label="Preview details"
        :aria-controls="id"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
        title="Preview details"
      >
        <ChevronDown :size="16" />
      </button>
    </div>
    <div
      :id="id"
      class="details ui-scroll"
      v-show="expanded"
      tabindex="0"
      role="group"
      aria-label="Preview details"
    >
      <p v-if="comet?.head">
        {{ comet.name }} · {{ comet.head.azimuth }} AZ · {{ comet.head.altitude }} ALT · Expected
        coma contrast · {{ comet.head.contrast }}
      </p>
      <p v-if="assessment?.advice">{{ comet ? 'Meteor shower · ' : '' }}{{ assessment.advice }}</p>
      <p v-if="assessment && assessment.warnings.length > 1" class="warning">
        {{ assessment.warnings.slice(1).join(' · ') }}
      </p>
      <template v-if="preview">
        <p>
          Activity {{ activity }} of peak · Sun {{ preview.optics.sky.sun.altitudeDeg.toFixed(1) }}°
          · Moon {{ preview.optics.moon.altitudeDeg.toFixed(1) }}°
        </p>
        <p>
          {{ radiantLabel }} radiant ·
          <template v-if="calendarUnavailable">Calendar guide unavailable</template>
          <template v-else-if="!preview.radiant">{{
            preview.activity ? 'Calendar guide unavailable' : '—'
          }}</template>
          <template v-else-if="preview.radiant.altitudeDeg < 0"
            >Below horizon · {{ preview.radiant.altitudeDeg.toFixed(1) }}° ALT</template
          >
          <template v-else
            >{{ preview.radiant.azimuthDeg.toFixed(1) }}° AZ ·
            {{ preview.radiant.altitudeDeg.toFixed(1) }}° ALT</template
          >
        </p>
      </template>
      <p v-if="result.current && result.current !== result.start">Now {{ result.current }}.</p>
      <p id="setup-changes">{{ result.playback }}. {{ result.view }} {{ result.replacement }}</p>
    </div>
  </div>
</template>
<style scoped>
.preview {
  flex: none;
  background: var(--carbon-deep);
  padding: 11px var(--inset);
  font-size: 12px;
  line-height: 1.35;
  color: var(--secondary);
}
.overview {
  position: relative;
  display: grid;
  gap: 6px;
}
.headline {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
  color: #9ee5d3;
  min-height: 20px;
  padding-right: 30px;
}
.headline strong {
  font-size: 14px;
}
.peak-date {
  display: none;
}
/* A short screen may not initially show the date actions. Keep the
   calculated alternative with the warning while scrolling the form. */
@media (max-height: 720px) {
  .peak-date {
    display: inline;
    font-weight: 450;
  }
}
.warning .headline,
.warning {
  color: var(--carbon-warning);
}
.values {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  color: var(--secondary);
}
.values strong {
  display: block;
  font: 500 14px/1.4 var(--carbon-mono);
  letter-spacing: -0.5px;
  color: var(--text);
}
.values .contrast {
  font: 550 13px/1.5 var(--font-ui);
  overflow-wrap: anywhere;
}
.toggle.ui-icon {
  position: absolute;
  top: -7px;
  right: -6px;
  background: transparent;
  color: var(--secondary);
  min-height: var(--carbon-row);
  width: var(--carbon-row);
}
.toggle[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.enable {
  padding: 3px 6px;
  min-height: 28px;
  font-size: 12px;
  color: var(--text);
}
.details {
  max-height: min(20dvh, 145px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 8px 0 1px;
  color: var(--secondary);
  scrollbar-width: thin;
}
.details p {
  margin: 0 0 3px;
}
@media (max-height: 600px) {
  .preview {
    padding-block: 6px;
  }
  .overview {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .headline {
    padding: 0;
    flex: 1;
    gap: 4px;
  }
  .headline strong {
    font-size: 13px;
  }
  .values {
    display: flex;
    gap: 10px;
  }
  .values > span:nth-child(n + 3),
  .overview:has(.enable, .peak-date) .values {
    display: none;
  }
  .toggle.ui-icon {
    position: static;
    flex: none;
    min-height: 32px;
    width: 29px;
  }
  .details {
    max-height: 16dvh;
  }
}
@media (max-height: 350px) {
  .headline strong:has(.peak-date) {
    font-size: 12px;
  }
  .peak-date {
    white-space: nowrap;
  }
  .values,
  .headline svg {
    display: none;
  }
  .preview {
    padding-block: 1px;
  }
}
:root[data-short-keyboard] .preview {
  padding: 0 6px;
}
:root[data-short-keyboard] .values,
:root[data-short-keyboard] .peak-date,
:root[data-short-keyboard] .headline svg {
  display: none;
}
:root[data-short-keyboard] .overview {
  display: flex;
  align-items: center;
}
:root[data-short-keyboard] .headline {
  flex: 1;
  padding: 0;
}
:root[data-short-keyboard] .toggle.ui-icon {
  position: static;
  width: 32px;
  min-height: 30px;
  height: 30px;
}
</style>
