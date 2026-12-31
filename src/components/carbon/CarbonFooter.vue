<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { Crosshair, Minus, Move, Plus } from '@lucide/vue'
import CompassStrip from '../CompassStrip.vue'
import TransportBar from '../TransportBar.vue'
import { cameraNudge } from '../../observer/cameraControls'
import { useShortcutTitle } from '../../observer/shortcuts'
import { maxFov, wrap, type View, type FieldMinimum } from '../../observer/view'

const props = defineProps<{
  view: View
  minimum: FieldMinimum
  compact: boolean
  replay?: boolean
  eclipse?: boolean
  covered: boolean
  resetDescription: string
  numerical: boolean
  seconds: number
  utcMs: number | null
  zone: string
}>()
const emit = defineEmits<{ time: []; reset: []; camera: []; navigate: []; skip: [delta: number] }>()
const fov = defineModel<number>('fov', { required: true })
const rate = defineModel<number>('rate', { required: true })
const playing = defineModel<boolean>('playing', { required: true })
const shortcut = useShortcutTitle()
const transport = useTemplateRef('transport')
defineExpose({ focusRate: () => transport.value?.focusRate() })
const fieldOfView = computed(() => Number(fov.value.toFixed(fov.value < 10 ? 1 : 0)))
function step(direction: -1 | 1) {
  emit('navigate')
  fov.value = cameraNudge(props.view, 'fov', direction, props.minimum, false)
}
</script>

<template>
  <footer class="carbon-footer" :class="{ covered, compact, replay, eclipse }">
    <slot name="visit" />
    <div class="bearing carbon-box">
      <button
        type="button"
        class="carbon-icon"
        aria-label="Reset view"
        :aria-description="resetDescription"
        :title="shortcut('Reset view · ' + resetDescription, 'R')"
        @click="emit('reset')"
      >
        <Crosshair aria-hidden="true" />
      </button>
      <CompassStrip :azimuth="view.azimuth" />
      <div class="angle">
        <output aria-live="off" data-testid="azimuth" aria-label="Azimuth"
          >{{ String(wrap(Math.round(view.azimuth))).padStart(3, '0') }}°</output
        >
        <span>AZ</span>
      </div>
    </div>
    <slot v-if="eclipse" name="eclipse" />
    <TransportBar
      v-else-if="!replay"
      ref="transport"
      :numerical="numerical"
      v-model:playing="playing"
      v-model:rate="rate"
      :seconds="seconds"
      :utc-ms="utcMs"
      :zone="zone"
      @time="emit('time')"
      @skip="emit('skip', $event)"
    />
    <div class="fov carbon-box">
      <button
        v-if="!compact && !replay"
        type="button"
        class="carbon-icon camera"
        aria-label="Camera"
        aria-haspopup="dialog"
        title="Camera · Aim and zoom the sky"
        @click="emit('camera')"
      >
        <Move aria-hidden="true" />
      </button>
      <div class="angle altitude">
        <output aria-live="off" data-testid="altitude" aria-label="Altitude"
          >{{ Math.round(view.altitude) }}°</output
        >
        <span>ALT</span>
      </div>
      <button
        type="button"
        class="carbon-icon zoom"
        aria-label="Zoom out"
        :title="shortcut('Zoom out', '-')"
        :disabled="fov >= maxFov"
        @click="step(1)"
      >
        <Minus aria-hidden="true" />
      </button>
      <label class="zoom-track ui-focus" title="Vertical field of view">
        <input
          v-model.number="fov"
          @input="emit('navigate')"
          type="range"
          aria-label="Field of view"
          :min="minimum"
          :max="maxFov"
          :step="fov < 10 ? 0.1 : 1"
          :aria-valuetext="fieldOfView + ' degrees'"
          :style="{ '--level': ((fov - minimum) / (maxFov - minimum)) * 100 + '%' }"
        />
        <output aria-live="off">{{ fieldOfView }}°</output>
        <span>FOV</span>
      </label>
      <button
        type="button"
        class="carbon-icon zoom"
        aria-label="Zoom in"
        :title="shortcut('Zoom in', '+')"
        :disabled="fov <= minimum"
        @click="step(-1)"
      >
        <Plus aria-hidden="true" />
      </button>
    </div>
  </footer>
</template>

<style scoped>
.hud.carbon footer.carbon-footer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  left: max(var(--carbon-gap), env(safe-area-inset-left));
  right: max(var(--carbon-gap), env(safe-area-inset-right));
  bottom: max(var(--carbon-gap), var(--visible-bottom));
  filter: none;
}
.carbon-footer :deep(.transport) {
  grid-column: 2;
  grid-row: 1;
}
.carbon-footer .bearing,
.carbon-footer .fov {
  display: flex;
  align-items: center;
  column-gap: 3px;
  padding: 4px;
  max-width: 100%;
  min-height: 44px;
  background: var(--carbon-deep);
}
.carbon-footer .bearing {
  justify-self: start;
  width: min(100%, 316px);
}
.carbon-footer .fov {
  width: min(100%, 310px);
  justify-self: end;
}
.carbon-footer .angle,
.zoom-track {
  display: flex;
  align-items: center;
  gap: 4px;
}
.carbon-footer .angle {
  padding-inline: 5px 9px;
}
.carbon-footer .angle:not(.altitude)::before {
  content: '';
  width: 1px;
  height: 21px;
  background: var(--carbon-line);
  margin-right: 5px;
}
.carbon-footer .angle span,
.zoom-track span {
  font: 500 11px/1 var(--carbon-sans);
  letter-spacing: 0.025em;
  color: var(--carbon-soft);
}
.carbon-footer output {
  color: var(--carbon-text);
  font: 500 13.5px/1.35 var(--carbon-sans);
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.carbon-footer .bearing button {
  margin: 0;
  width: var(--carbon-row);
  height: var(--carbon-row);
  border-radius: var(--carbon-control);
  color: var(--carbon-text);
}
.carbon-footer .zoom svg {
  width: 15px;
}
.carbon-footer .fov output {
  min-width: 3ch;
}
.zoom-track {
  padding-inline: 5px;
  flex: 1;
  min-width: 0;
  border-radius: var(--carbon-control);
}
.zoom-track:has(:focus-visible) :is(span, output) {
  color: inherit;
}
.zoom-track input {
  min-width: 44px;
  width: 100%;
  height: var(--carbon-row);
  cursor: pointer;
  pointer-events: auto;
  margin-right: 6px;
}
@media not (forced-colors: active) {
  .zoom-track input {
    --knob: var(--carbon-main);
    --knob-edge: var(--carbon-deep);
  }
  .zoom-track input:focus-visible {
    --track: var(--carbon-ink);
    --knob: var(--carbon-ink);
    --knob-edge: var(--carbon-focus);
    background: none;
    box-shadow: none;
  }
}
@media (max-width: 1080px) {
  .fov .zoom,
  .angle span,
  .carbon-footer .fov .angle span {
    display: none;
  }
  .carbon-footer .angle {
    padding-inline: 2px 4px;
  }
}
@media (max-width: 925px) {
  .carbon-footer:not(.compact) .bearing {
    width: auto;
  }
  .carbon-footer:not(.compact) .bearing .compass,
  .carbon-footer:not(.compact) .zoom-track span {
    display: none;
  }
}
@media (max-width: 845px) {
  .carbon-footer:not(.compact) .fov .altitude {
    display: none;
  }
}
.carbon-footer.compact .zoom,
.carbon-footer.compact .angle span {
  display: none;
}
.carbon-footer.compact .bearing,
.carbon-footer.compact .fov {
  position: fixed;
  top: calc(max(var(--carbon-gap), var(--visible-top)) + 64px);
  min-height: 44px;
  padding: 1px 5px;
}
.carbon-footer.compact .bearing {
  right: calc(50% + 3px);
  width: min(48vw - 12px, 214px);
}
.carbon-footer.compact .fov {
  left: calc(50% + 3px);
  width: min(48vw - 12px, 190px);
}
.carbon-footer.compact .zoom-track span {
  display: none;
}
.carbon-footer.compact .zoom-track {
  padding-inline: 3px;
}
.carbon-footer.compact .angle {
  padding-inline: 1px;
}
.carbon-footer.compact .angle::before {
  display: none;
}
.carbon-footer.compact .zoom-track input {
  margin-right: 1px;
}
.hud.carbon .carbon-footer.compact {
  display: flex;
  justify-content: center;
}
.carbon-footer.compact.covered :is(.bearing, .fov) {
  display: none;
}
@media (orientation: landscape) and (min-width: 560px) {
  .hud.carbon .carbon-footer.compact.covered {
    /* The live panel stays on the left. Let the timer wrap at the actual
       width remaining after display cutouts have been accounted for. */
    container: playback-space / inline-size;
    left: min(
      calc(100vw - max(var(--carbon-gap), env(safe-area-inset-right)) - 264px),
      calc(max(var(--carbon-gap), env(safe-area-inset-left)) + 352px)
    );
    justify-content: flex-end;
  }
  .hud.carbon footer.carbon-footer.compact:not(.covered) {
    display: grid;
    grid-template-columns: minmax(52px, 1fr) auto minmax(80px, 1fr);
  }
  .carbon-footer.compact .bearing,
  .carbon-footer.compact .fov {
    position: static;
    max-width: 100%;
    padding: 1px 3px;
  }
  .carbon-footer.compact .bearing {
    width: 214px;
  }
  .carbon-footer.compact .fov {
    width: 170px;
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-width: 760px) {
  .carbon-footer.compact .bearing {
    width: auto;
  }
  .carbon-footer.compact .bearing .compass,
  .carbon-footer.compact .altitude {
    display: none;
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-width: 635px) {
  .carbon-footer.compact .angle,
  .carbon-footer.compact .zoom-track output {
    display: none;
  }
}
@media (max-width: 559px) and (max-height: 339px) {
  .hud.carbon .carbon-footer.compact {
    bottom: max(4px, var(--visible-bottom));
    inset-inline: max(6px, env(safe-area-inset-left)) max(6px, env(safe-area-inset-right));
  }
  .carbon-footer.compact .bearing,
  .carbon-footer.compact .fov {
    top: calc(max(4px, var(--visible-top)) + var(--target) + 8px);
    padding: 1px 3px;
    min-height: var(--target);
  }
  .carbon-footer.compact .bearing {
    left: auto;
    right: calc(max(6px, env(safe-area-inset-right)) + 109px);
    width: auto;
  }
  .carbon-footer.compact .fov {
    left: auto;
    right: max(6px, env(safe-area-inset-right));
    width: 104px;
  }
  .carbon-footer.compact .bearing button,
  .carbon-footer.compact .fov input {
    min-width: var(--target);
    min-height: var(--target);
    width: var(--target);
    height: var(--target);
  }
  .hud.carbon footer.carbon-footer.compact:not(.covered) :is(.bearing, .fov) {
    display: flex;
  }
  .carbon-footer.compact :is(.angle, .compass) {
    display: none;
  }
}
@media (forced-colors: active) {
  .carbon-footer .bearing,
  .carbon-footer .fov {
    background: Canvas;
  }
}
@media (max-width: 559px) and (max-height: 430px) {
  .hud.carbon footer.carbon-footer.compact:has(.visit-dock:not(.folded)) :is(.bearing, .fov) {
    display: none;
  }
}

@media (min-width: 1081px) {
  .carbon-footer .bearing {
    width: min(100%, 218px);
  }
  .carbon-footer .fov {
    width: min(100%, 292px);
  }
}
@media (orientation: portrait) and (max-width: 760px), (max-width: 559px) {
  .hud.carbon .carbon-footer.compact {
    bottom: calc(max(var(--carbon-gap), var(--visible-bottom)) + 61px);
  }
}
:global(:root[data-keyboard] .hud.carbon .carbon-footer.compact) {
  bottom: max(var(--carbon-gap), var(--visible-bottom));
}

@media (max-width: 362px) {
  :global(.hud.carbon:has(.extended) .carbon-footer.compact) {
    bottom: calc(max(var(--carbon-gap), var(--visible-bottom)) + 108px);
  }
}
@media (orientation: landscape) and (min-width: 560px) and (max-height: 600px),
  (orientation: landscape) and (min-width: 560px) and (max-width: 760px) {
  .hud.carbon .carbon-footer.compact.covered {
    left: min(
      calc(100vw - max(var(--carbon-gap), env(safe-area-inset-right)) - 228px),
      calc(max(var(--carbon-gap), env(safe-area-inset-left)) + 424px)
    );
  }
}

.hud.carbon footer.carbon-footer.replay {
  grid-template-columns: minmax(0, 1fr) 528px minmax(0, 1fr);
  pointer-events: none;
}
.carbon-footer.replay .bearing,
.carbon-footer.replay .fov {
  pointer-events: auto;
}
.carbon-footer.replay .fov {
  grid-column: 3;
}
@media (max-width: 1149px), (max-height: 600px) {
  .hud.carbon footer.carbon-footer.replay {
    display: none;
  }
}
.hud.carbon footer.carbon-footer.eclipse:is(:not(.compact), .compact:not(.covered)) {
  grid-template-columns: minmax(0, 1fr) min(48vw, 428px) minmax(0, 1fr);
  align-items: end;
}
.carbon-footer.eclipse .fov {
  grid-column: 3;
}
.carbon-footer.eclipse .bearing {
  grid-column: 1;
}
@media (orientation: landscape) and (min-width: 560px) and (max-width: 930px),
  (orientation: landscape) and (max-height: 460px) {
  .hud.carbon footer.carbon-footer.eclipse.compact:not(.covered) {
    display: flex;
    justify-content: center;
  }
  .hud.carbon footer.carbon-footer.eclipse.compact :is(.bearing, .fov) {
    display: none;
  }
  :global(.hud.carbon:has(.extended) .carbon-footer.eclipse.compact) {
    --lunar-inset: 124px;
  }
}
</style>
