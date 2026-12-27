<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { Pause, Play, Repeat2, RotateCcw, StepBack, StepForward } from '@lucide/vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import { stepDuration, stepLabel } from '../observer/timelineSteps'
import TimelineAge from './TimelineAge.vue'
const props = defineProps<{
  workspace: 'train' | 'recovery'
  inspection: FlightInspection
  compact: boolean
  step: number
  age: string
  rates: readonly number[]
}>()
const ui = props.inspection
const emit = defineEmits<{ seek: [ms: number, play?: boolean] }>()
const playing = defineModel<boolean>('playing', { required: true })
const rate = defineModel<number>('rate', { required: true })
const stamp = useTemplateRef('stamp')
const train = props.workspace === 'train'
const duration = computed(() => stepDuration(props.step))
const replay = train ? 'Replay from entry' : 'Replay recovery'
defineExpose({
  moved: (time: number, message: string) => stamp.value?.moved(time, message),
  clearFeedback: () => stamp.value?.clearFeedback(),
})
</script>
<template>
  <Teleport defer to="#study-playback">
    <div class="study-transport">
      <div class="transport">
        <Teleport to="#more-playback" :disabled="!compact" defer>
          <button :aria-label="replay" :title="replay" @click="emit('seek', ui.start, true)">
            <RotateCcw /><span v-if="compact">Replay</span>
          </button>
        </Teleport>
        <button
          :aria-label="'Back ' + duration"
          :title="'Back ' + duration"
          @click="emit('seek', ui.utcMs - step)"
        >
          <StepBack />
        </button>
        <button
          :aria-label="(playing ? 'Pause ' : 'Play ') + workspace"
          class="ui-primary"
          @click="playing = !playing"
        >
          <Pause v-if="playing" fill="currentColor" /><Play v-else fill="currentColor" /><span
            v-if="!compact"
            >{{ playing ? 'Pause' : 'Play' }}</span
          >
        </button>
        <button
          :aria-label="'Forward ' + duration"
          :title="'Forward ' + duration"
          @click="emit('seek', ui.utcMs + step)"
        >
          <StepForward />
        </button>
        <span v-if="!compact" class="step ui-number">{{ stepLabel(step) }}</span>
        <TimelineAge ref="stamp" :utc-ms="ui.utcMs" :editing="false">
          <strong class="study-age ui-number" :data-testid="workspace + '-age'">{{ age }}</strong>
        </TimelineAge>
        <select v-model.number="rate" :aria-label="train ? 'Train speed' : 'Recovery speed'">
          <option v-for="r in rates" :value="r" :key="r">{{ r }}×</option>
        </select>
        <Teleport to="#more-playback" :disabled="!compact" defer>
          <button
            :aria-pressed="ui.loop"
            :aria-label="'Loop ' + workspace"
            :title="'Loop ' + workspace"
            @click="ui.loop = !ui.loop"
          >
            <Repeat2 /><span v-if="compact">Loop</span>
          </button>
        </Teleport>
      </div>
      <Teleport to="#more-playback" :disabled="!compact" defer>
        <div
          class="study-jumps jumps"
          role="group"
          :aria-label="train ? 'Jump to train age' : 'Jump to recovery time'"
        >
          <slot />
        </div>
      </Teleport>
    </div>
  </Teleport>
</template>
