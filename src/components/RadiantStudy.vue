<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { ArrowLeft, Move, Scan } from '@lucide/vue'
import { useRadiantStudy } from '../observer/useRadiantStudy'
const study = useRadiantStudy()
defineEmits<{ camera: [] }>()
const back = ref<HTMLButtonElement | null>(null)
let origin: HTMLElement | null = null
watch(
  () => study.active,
  async (on) => {
    if (on) origin = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await nextTick()
    if (on) back.value?.focus({ preventScroll: true })
    else if (origin?.isConnected) origin.focus({ preventScroll: true })
  },
)
</script>

<template>
  <section
    v-if="study.active && study.geometry"
    class="relationship"
    aria-label="Radiant relationship"
  >
    <div class="study-actions glass" data-guide-obstacle>
      <button class="ui-button" ref="back" type="button" @click="study.close()">
        <ArrowLeft :size="16" />Return to flight
      </button>
      <button
        class="ui-icon"
        type="button"
        aria-label="Frame relationship"
        title="Frame relationship"
        @click="study.frame()"
      >
        <Scan :size="17" />
      </button>
      <button
        class="ui-icon"
        type="button"
        aria-label="Camera"
        aria-haspopup="dialog"
        title="Camera · Aim and zoom the sky"
        @click="$emit('camera')"
      >
        <Move :size="17" aria-hidden="true" />
      </button>
    </div>
    <div class="legend ui-panel" data-guide-obstacle>
      <div class="location">
        <strong>{{ study.shower }}</strong> · Peak in {{ study.geometry.peakRegion ?? '—' }} ·
        Radiant in {{ study.geometry.radiantRegion }}
      </div>
      <div class="keys">
        <span>Flight path</span>
        <span class="dashed">Backward extension</span>
        <span class="offset ui-number"
          >{{ study.geometry.sourceOffset.toFixed(2) }}° from mean</span
        >
      </div>
      <small v-if="study.partial"
        >Part of this path is beyond the frame or below the horizon.</small
      >
    </div>
  </section>
</template>

<style scoped>
.relationship {
  position: fixed;
  inset: 0;
  pointer-events: none;
  color: var(--text);
  font-size: var(--size-body);
}
.study-actions {
  position: absolute;
  left: max(var(--edge), env(safe-area-inset-left));
  top: var(--top);
  display: flex;
  align-items: center;
  padding: 4px;
  gap: 2px;
  border-radius: var(--radius-panel, 18px);
  pointer-events: auto;
}
.study-actions button {
  color: var(--action-hover);
  white-space: nowrap;
  display: flex;
  gap: 7px;
  align-items: center;
  min-height: var(--target);
}
.study-actions .ui-button {
  padding-inline: 12px;
}
.study-actions .ui-icon {
  justify-content: center;
  width: var(--target);
}
.legend {
  position: absolute;
  bottom: max(var(--space-4), env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 28px);
  padding: 10px 16px;
  text-align: center;
  text-wrap: balance;
}
.location strong {
  color: var(--mint);
}
.keys {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 4px 14px;
  font-size: var(--size-note);
  color: var(--secondary);
  margin-top: 4px;
}
.keys span:not(.offset)::before {
  display: inline-block;
  content: '';
  width: 18px;
  border-top: 2px solid var(--action);
  vertical-align: middle;
  margin-right: 6px;
}
.keys span.dashed::before {
  border-top-style: dashed;
}
.offset {
  color: var(--text);
}
.legend small {
  display: block;
  color: var(--secondary);
  margin-top: 5px;
}
@media (max-height: 500px) {
  .legend {
    bottom: max(5px, env(safe-area-inset-bottom));
    padding: 6px 12px;
    font-size: var(--size-note);
  }
  .study-actions {
    top: 6px;
  }
}
</style>
