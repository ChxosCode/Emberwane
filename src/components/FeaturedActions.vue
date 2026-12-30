<script setup lang="ts">
import { research } from '../exploration/research'
import { RotateCcw, Crosshair } from '@lucide/vue'
import { examples, type FeaturedMeteor } from '../observer/examples'

defineProps<{ meteor: FeaturedMeteor; floating?: boolean }>()
defineEmits<{ replay: [meteor: FeaturedMeteor]; inspect: [meteor: FeaturedMeteor] }>()
</script>

<template>
  <div class="featured" :class="{ floating }" role="group" aria-label="Featured meteor">
    <strong :role="floating ? 'status' : undefined">
      Featured {{ examples[meteor.id].shower.singular }}
    </strong>
    <button
      type="button"
      class="ui-button replay"
      aria-description="Restore the featured view and play at normal speed from three seconds before the meteor."
      @click="$emit('replay', meteor)"
    >
      <RotateCcw :size="15" aria-hidden="true" />Watch again
    </button>
    <button
      type="button"
      class="ui-button inspect"
      :aria-label="
        (research ? 'Inspect featured ' : 'Replay featured ') + examples[meteor.id].shower.singular
      "
      title="Pause on the featured meteor"
      @click="$emit('inspect', meteor)"
    >
      <Crosshair :size="15" aria-hidden="true" />{{ research ? 'Inspect' : 'Replay' }}
    </button>
  </div>
</template>

<style scoped>
.featured {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  align-items: center;
  font-size: var(--size-note);
  line-height: 1.2;
}
.featured:not(.floating) {
  margin-bottom: var(--space-2);
  border-bottom: 1px solid var(--line);
  padding-bottom: var(--space-2);
}
strong {
  flex: 1 1 min-content;
  min-width: min-content;
  margin-right: auto;
  font-weight: 500;
}
button {
  white-space: nowrap;
  font-size: inherit;
}
.replay {
  color: var(--action-hover);
  background: #ffa34914;
}
.inspect {
  color: var(--mint);
  background: var(--selected);
}
.floating strong {
  margin-right: var(--space-2);
}
@media (pointer: coarse), (max-width: 760px), (max-height: 600px) {
  button {
    min-height: var(--target);
  }
}
@media (max-width: 440px), (max-width: 680px) and (max-height: 475px) {
  .floating strong {
    margin-right: var(--space-1);
  }
  button {
    padding-inline: 5px;
  }
}
@media (max-width: 370px), (max-width: 680px) and (max-height: 475px) {
  button svg {
    display: none;
  }
}
</style>
