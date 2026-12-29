<script setup lang="ts">
import { computed } from 'vue'
import { ChevronDown, Clapperboard, Layers, Search } from '@lucide/vue'
import { useShortcutTitle } from '../../observer/shortcuts'
import { meteorStatus } from '../../observer/activityReadings'

const props = defineProps<{
  inspecting: boolean
  mapped: boolean
  cometObservation: boolean
  compact: boolean
  expanded: boolean
  covered: boolean
  name: string
  date: string
  entries: boolean
  flights: boolean
  outOfSeason: boolean
  authored: boolean
}>()
defineEmits<{ settings: []; toggle: []; find: []; scenario: [] }>()
const shortcut = useShortcutTitle()
const stamp = computed(() => props.date.split('·').at(-1)?.trim())
const status = computed(() =>
  props.mapped && !props.cometObservation ? meteorStatus(props) : null,
)
</script>

<template>
  <div v-if="!inspecting" class="carbon-box observation-title" :class="{ covered }">
    <button
      type="button"
      class="carbon-button settings"
      :aria-label="[name, status?.label, 'Observation settings'].filter(Boolean).join(' · ')"
      :aria-description="status ? date + '. ' + status.detail : date"
      :title="
        [shortcut('Observation settings', 'M'), status && date, status?.detail]
          .filter(Boolean)
          .join(' · ')
      "
      aria-haspopup="dialog"
      @click="$emit('settings')"
    >
      <span :class="{ 'with-state': status }">
        <span class="title-line">
          <strong>{{ name }}</strong>
          <span v-if="status" class="activity-state">{{ status.label }}</span>
        </span>
        <small v-if="date">{{ cometObservation && compact ? stamp : date }}</small>
      </span>
      <ChevronDown aria-hidden="true" :size="15" />
    </button>
    <div v-if="mapped" class="subjects" :hidden="compact && covered">
      <button
        id="carbon-sky-toggle"
        class="carbon-button"
        type="button"
        :aria-expanded="expanded"
        aria-controls="sky-details"
        :aria-label="'Sky map ' + stamp"
        title="Sky · Highlights and controls"
        @click="$emit('toggle')"
      >
        <Layers aria-hidden="true" />
        <span>Sky</span>
        <ChevronDown class="carat" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="carbon-button"
        aria-label="Find"
        :title="shortcut('Find objects and controls', 'N')"
        @click="$emit('find')"
      >
        <Search aria-hidden="true" /><span>Find</span>
      </button>
      <button
        type="button"
        class="carbon-button"
        aria-label="Scenario overview"
        title="Scenario overview, opening and replay"
        aria-haspopup="dialog"
        @click="$emit('scenario')"
      >
        <Clapperboard aria-hidden="true" /><span>Scenario</span>
      </button>
    </div>
  </div>
  <!-- Keep the same launchers mounted when a guided visit opens an inspection. -->
  <div :class="inspecting ? 'pass-through' : 'observation-actions'">
    <slot name="explore" />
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
.subjects:not([hidden]),
.observation-actions :deep(.tools) {
  display: flex;
  align-items: center;
}
.observation-title,
.observation-actions {
  pointer-events: auto;
  padding: 5px;
  gap: 2px;
  min-height: 48px;
  background: var(--carbon-deep);
  border-radius: var(--carbon-radius);
  box-shadow: var(--carbon-shadow);
}
.observation-title {
  max-width: 51%;
}
.settings {
  justify-content: space-between;
  gap: 15px;
  text-align: left;
  padding: 0 8px;
  min-width: 0;
  line-height: 1.15;
}
.settings span {
  min-width: 0;
}
/* The status can borrow the date's row when enlarged text makes the
   title too wide. The settings action still describes the site and date. */
.with-state {
  font-size: 15.5px;
  max-height: 2lh;
  overflow: hidden;
}
.title-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 7px;
}
.title-line strong {
  flex: none;
  max-width: 100%;
}
.settings .activity-state {
  color: var(--carbon-warning);
  font-size: 12px;
  font-weight: 550;
  flex: none;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.settings :is(strong, small) {
  display: block;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}
.settings strong {
  font-weight: 570;
  font-size: 15.5px;
  letter-spacing: -0.28px;
}
.settings small {
  margin-top: 2px;
  font-size: 12.5px;
  font-weight: 430;
  color: var(--carbon-soft);
  font-variant-numeric: tabular-nums;
}
.settings:focus-visible :is(small, .activity-state) {
  color: inherit;
}
.settings svg,
.subjects .carat {
  width: 14px;
  height: 14px;
}
.subjects {
  gap: 2px;
}
.subjects button {
  min-width: var(--carbon-row);
  min-height: max(36px, var(--carbon-row));
}
.subjects button:first-child {
  font-weight: 570;
}
.subjects button[aria-expanded='true'] {
  background: var(--carbon-selected);
}
.subjects button[aria-expanded='true'] .carat {
  transform: rotate(180deg);
}
.subjects::before,
.observation-actions :deep(.tools)::before {
  content: '';
  width: 1px;
  height: 22px;
  background: var(--carbon-line);
  margin-inline: 5px 7px;
}
.observation-actions {
  margin-left: auto;
}
.observation-actions :deep(.tools) {
  gap: 1px;
  margin: 0;
}
.observation-actions :deep(.launch),
.observation-actions :deep(.exits > button),
.observation-actions :deep(.tools > button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--carbon-row);
  width: auto;
  min-height: max(36px, var(--carbon-row));
  height: auto;
  padding: 0 10px;
  font: 500 14px/1.25 var(--carbon-sans);
  color: var(--carbon-text);
  background: transparent;
  border: 0;
  border-radius: var(--carbon-control);
  box-shadow: none;
  backdrop-filter: none;
}
.observation-actions :deep(.tools > button) {
  padding: 0;
}
.observation-actions :deep(.tools > button svg) {
  width: 18px;
  height: 18px;
}
.observation-actions :deep(.launch .mode > span:first-child),
.observation-actions :deep(.launch:not(.visiting) .mode) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
}
.observation-actions :deep(.launch .example) {
  color: inherit;
  font-size: 12px;
}
.observation-actions :deep(.launch .example)::before {
  content: none;
}
.observation-actions :deep(.launch .action) {
  color: inherit;
  padding: 0;
  border: none;
  gap: 7px;
}
@media (hover: hover) {
  .observation-actions :deep(.tools > button:hover),
  .observation-actions :deep(.launch:hover),
  .observation-actions :deep(.exits > button:hover) {
    background: var(--carbon-hover);
  }
}
.observation-actions :deep(.tools > button:focus-visible),
.observation-actions :deep(.launch:focus-visible),
.observation-actions :deep(.exits > button:focus-visible) {
  background: var(--carbon-focus);
  color: var(--carbon-focus-text);
  box-shadow: none;
}
@media (max-width: 1100px) and (min-width: 761px) and (min-height: 601px),
  (orientation: landscape) and (min-width: 560px) and (max-height: 600px) and (max-width: 760px) {
  .subjects button {
    padding-inline: 5px;
    gap: 5px;
  }
  .subjects .carat {
    display: none;
  }
  .settings {
    gap: 4px;
    padding-inline: 4px;
  }
}
@media (min-width: 761px) and (max-width: 960px) and (min-height: 601px),
  (orientation: landscape) and (min-width: 560px) and (max-width: 690px) {
  .subjects button span {
    display: none;
  }
  .observation-actions :deep(.launch),
  .observation-actions :deep(.exits > button) {
    padding-inline: 6px;
    gap: 3px;
    font-size: 13px;
  }
}
@media (max-width: 760px), (max-height: 600px) {
  .observation-title,
  .observation-actions {
    padding: 3px;
    min-height: 50px;
  }
  .observation-title {
    max-width: unset;
    flex-shrink: 1;
  }
  .observation-actions {
    flex: none;
  }
  .settings strong,
  .with-state {
    font-size: 14px;
  }
  .settings small {
    font-size: 12px;
  }
  .settings {
    gap: 7px;
  }
  .observation-actions :deep(.launch) {
    padding-inline: 8px;
    justify-content: center;
  }
  .observation-actions :deep(.launch.visiting) {
    gap: 0;
    flex-direction: column;
  }
  .observation-actions :deep(.tools)::before {
    margin-inline: 2px;
  }
  .observation-actions :deep(.tools > .more) {
    font-size: 0;
    gap: 0;
  }
  .observation-title.covered {
    max-width: calc(100% - 138px);
  }
}
@media (max-width: 559px), (max-width: 760px) and (orientation: portrait) {
  .subjects:not([hidden]) {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(max(var(--carbon-gap), var(--visible-bottom)) + 64px);
    padding: 4px;
    background: var(--carbon-deep);
    box-shadow: var(--carbon-shadow);
    border-radius: var(--carbon-radius);
    max-width: calc(100vw - 24px);
  }
  .subjects::before {
    display: none;
  }
  .subjects button {
    gap: 6px;
    padding-inline: 8px;
  }
  .observation-actions :deep(.tools)::before {
    display: none;
  }
}
@media (max-width: 370px) {
  .subjects .carat {
    display: none;
  }
  .subjects button {
    padding-inline: 6px;
    gap: 4px;
    font-size: 13px;
  }
  .observation-actions :deep(.launch .action > svg) {
    display: none;
  }
  .settings {
    gap: 3px;
    padding-inline: 5px;
  }
}
@media (max-width: 559px) and (max-height: 339px) {
  :global(.hud.carbon > header) {
    padding-top: max(4px, var(--visible-top));
    inset-inline: max(6px, env(safe-area-inset-left)) max(6px, env(safe-area-inset-right));
  }
  .observation-title,
  .observation-actions {
    padding: 1px;
    min-height: var(--target);
  }
  .observation-actions :deep(.tools > button),
  .observation-actions :deep(.launch),
  .subjects button,
  .settings {
    min-width: var(--target);
    min-height: var(--target);
  }
  .subjects:not([hidden]) {
    left: max(6px, env(safe-area-inset-left));
    top: calc(max(4px, var(--visible-top)) + var(--target) + 8px);
    transform: none;
    bottom: auto;
    gap: 0;
    padding: 1px;
  }
  .subjects button span,
  .subjects .carat {
    display: none;
  }
}
@media (min-width: 560px) and (orientation: landscape) and (max-height: 600px),
  (min-width: 560px) and (orientation: landscape) and (max-width: 760px) {
  :global(.hud.carbon > header:has(.observation-title.covered)) {
    left: min(
      calc(100vw - max(var(--carbon-gap), env(safe-area-inset-right)) - 264px),
      calc(max(var(--carbon-gap), env(safe-area-inset-left)) + 352px)
    );
  }
}
@media (forced-colors: active) {
  .observation-title,
  .observation-actions,
  .subjects:not([hidden]) {
    background: Canvas;
    color: CanvasText;
  }
}
</style>
