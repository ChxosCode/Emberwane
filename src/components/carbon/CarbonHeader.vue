<script setup lang="ts">
import { ChevronDown, MapPin, Telescope, Undo2 } from '@lucide/vue'
import EssentialsRail, { type PrimaryDestination } from './EssentialsRail.vue'

defineProps<{
  inspecting: boolean
  mapped: boolean
  visiting: boolean
  compact: boolean
  expanded: boolean
  finding: boolean
  name: string
  description: string
  origin?: string | undefined
}>()
defineEmits<{ location: []; choose: [page: PrimaryDestination]; leave: [] }>()
</script>

<template>
  <div v-if="!inspecting" class="carbon-box observation-title">
    <button
      type="button"
      class="carbon-button settings"
      :aria-label="mapped ? 'Change location' : 'Observation settings'"
      :aria-description="name + ' · ' + description"
      :title="name + ' · ' + description + (mapped ? ' · Change location' : '')"
      aria-haspopup="dialog"
      @click="$emit('location')"
    >
      <component :is="visiting ? Telescope : MapPin" aria-hidden="true" />
      <span
        ><strong>{{ name }}</strong
        ><small>{{ description }}</small></span
      >
      <ChevronDown class="caret" aria-hidden="true" />
    </button>
    <button
      v-if="visiting"
      type="button"
      class="carbon-button leave"
      aria-label="Leave visit"
      :aria-description="'Return to ' + origin"
      :title="'Return to ' + origin"
      @click="$emit('leave')"
    >
      <Undo2 aria-hidden="true" />{{ compact ? 'Back' : 'Leave visit' }}
    </button>
  </div>
  <EssentialsRail
    v-if="!inspecting && mapped"
    :active="expanded ? (finding ? 'find' : 'sky') : null"
    @choose="$emit('choose', $event)"
  />
  <div v-if="!inspecting && !mapped" class="carbon-box demo-nav">
    <button type="button" class="carbon-button" @click="$emit('choose', 'explore')">Explore</button>
  </div>
  <!-- The same native dialogs remain mounted as a visit switches into Flight. -->
  <slot name="explore" />
  <div :class="inspecting ? 'pass-through' : 'observation-actions carbon-box'">
    <slot name="tools" />
  </div>
</template>

<style scoped>
.pass-through {
  display: contents;
}
:global(.hud.carbon > header) {
  filter: none;
  padding-top: max(var(--carbon-gap), var(--visible-top));
  inset-inline: max(var(--carbon-gap), env(safe-area-inset-left))
    max(var(--carbon-gap), env(safe-area-inset-right));
  gap: 8px;
  align-items: flex-start;
}
.observation-title,
.observation-actions,
.observation-actions :deep(.tools) {
  display: flex;
  align-items: center;
}
.observation-title,
.observation-actions,
.demo-nav {
  padding: 4px;
  gap: 2px;
  min-height: 46px;
  background: var(--carbon-deep);
}
.observation-actions {
  margin-left: auto;
  flex: none;
  position: relative;
}
.settings {
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  min-width: 0;
  min-height: 38px;
  padding: 2px 8px;
  line-height: 1.2;
}
.settings span {
  min-width: 0;
  flex: 1;
  width: clamp(76px, 100%, 250px);
}
.settings :is(strong, small) {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings strong {
  font-size: 14px;
  font-weight: 590;
  letter-spacing: -0.2px;
}
.settings small {
  font-size: 12px;
  margin-top: 2px;
  color: var(--carbon-soft);
  font-weight: 400;
}
.settings .caret {
  width: 14px;
  height: 14px;
}
.leave {
  flex: none;
  font-size: 13px;
  background: var(--carbon-field);
}
.observation-actions :deep(.tools) {
  gap: 1px;
  margin: 0;
}
.observation-actions :deep(.tools > button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: max(36px, var(--carbon-row));
  min-height: max(36px, var(--carbon-row));
  width: auto;
  height: auto;
  padding: 0;
  font: 500 14px/1.25 var(--carbon-sans);
  color: var(--carbon-text);
  background: transparent;
  border: 0;
  border-radius: var(--carbon-control);
  box-shadow: none;
  backdrop-filter: none;
}
.observation-actions :deep(.tools > button svg) {
  width: 18px;
  height: 18px;
}
@media (hover: hover) {
  .observation-actions :deep(.tools > button:hover) {
    background: var(--carbon-hover);
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .observation-title,
  .demo-nav,
  .observation-actions {
    padding: 2px;
  }
  .settings {
    min-height: 44px;
    gap: 5px;
    padding: 2px 5px;
  }
  .leave {
    padding-inline: 6px;
    gap: 4px;
  }
}
@media (max-width: 380px) {
  .settings .caret,
  .leave svg {
    display: none;
  }
  .settings {
    gap: 3px;
  }
}
</style>
