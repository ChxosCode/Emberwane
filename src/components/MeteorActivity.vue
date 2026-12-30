<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { Activity, Clock3, Play, RotateCcw, Search, SlidersHorizontal, X } from '@lucide/vue'
import { useNavigationSurface } from '../observer/navigationSurfaces'
import type { Observer } from '../observer/scenarioPreview'
import type { FeaturedMeteor } from '../observer/examples'
import { useShower } from '../observer/shower'
import { useSkyReport } from '../observer/useSkyReport'
import { showerKey } from '../simulation/showers'
import { civil } from '../exploration/civil'
import { magnitude } from '../observer/measurements'

const { app, available } = defineProps<{ app: Observer; available: boolean }>()
const emit = defineEmits<{
  open: []
  instant: []
  watch: [meteor: FeaturedMeteor]
  settings: []
  explore: []
  restore: []
}>()
const expanded = defineModel<boolean>('expanded', { required: true })
const panel = useTemplateRef('panel')
const handle = useTemplateRef('handle')
const ui = app.inspection
const shower = useShower()
const featured = app.featured
const recent = app.lastViewed
const start = computed(() => app.entryWindow.value?.startMs)
const floor = computed(() => app.entryWindow.value?.earliestUtcMs)
const site = computed(() => app.snapshot.value?.site)
const options = computed(() =>
  expanded.value &&
  site.value &&
  start.value !== undefined &&
  ui.flightsEnabled &&
  available &&
  !ui.inspecting
    ? {
        startMs: start.value,
        ...(floor.value !== undefined && { earliestUtcMs: floor.value }),
        site: site.value,
        conditions: app.observing.value,
        seed: app.seed.value,
        minimumMg: app.minimumMg.value,
        model: ui.skyModel,
        profile: ui.profile,
        structure: ui.structure,
        showerKey: showerKey(shower.value),
      }
    : null,
)
function close() {
  expanded.value = false
  handle.value?.focus({ preventScroll: true })
}
useNavigationSurface(() => (expanded.value ? panel.value : null), { dismiss: close })
const {
  report,
  searching,
  minute,
  progress,
  notice,
  failed,
  find,
  cancelByUser,
  cancelSearch,
  phase,
  retry,
} = useSkyReport(
  () => options.value,
  (hit, at) => app.inspectEntry(hit.flight.entry, true, at),
)
watch(() => ui.navigationRevision, cancelSearch)
function search() {
  const frame = app.entryWindow.value
  if (!frame || !options.value) return
  app.playing.value = false
  find('crossing', frame.utcMs, frame.epochUtcMs)
}
const brightest = computed(() => report.value?.brightest)
function time(ms: number) {
  const t = civil(ms, app.travel.place.zone)
  return t.clock + ' ' + t.short
}
</script>
<template>
  <Teleport defer to="#activity-launcher">
    <button
      type="button"
      class="carbon-icon"
      title="Meteor activity"
      aria-label="Meteor activity"
      aria-controls="entry-details"
      ref="handle"
      :aria-expanded="expanded"
      @click="expanded ? close() : emit('open')"
    >
      <Activity aria-hidden="true" />
    </button>
  </Teleport>
  <aside
    v-if="expanded"
    ref="panel"
    class="carbon-box carbon-sky entries-panel recovery-list"
    id="entry-details"
    aria-labelledby="entry-heading"
  >
    <div class="sky-head">
      <h2 id="entry-heading" tabindex="-1">Meteor activity</h2>
      <button
        type="button"
        class="carbon-icon"
        aria-label="Meteor settings"
        @click="emit('settings')"
      >
        <SlidersHorizontal />
      </button>
      <button type="button" class="carbon-icon" aria-label="Close meteor activity" @click="close">
        <X />
      </button>
    </div>
    <div class="map-details">
      <div class="crossings">
        <template v-if="!ui.flightsEnabled">
          <p>Meteors are off. Your viewing conditions are unchanged.</p>
          <button class="carbon-primary" @click="ui.flightsEnabled = true">Show meteors</button>
        </template>
        <template v-else-if="available">
          <button class="carbon-button crossing" @click="emit('instant')" :disabled="!recent">
            <Clock3 aria-hidden="true" /><span
              >Last meteor<small>{{
                recent ? 'In your view · ' + time(recent.instant) : 'No recent meteor in view'
              }}</small></span
            >
          </button>
          <div v-if="featured" class="feature">
            <button class="carbon-button crossing" @click="app.inspectFeatured(featured)">
              <Play aria-hidden="true" /><span
                >Featured meteor<small>Replay this crossing</small></span
              >
            </button>
            <button class="carbon-button" @click="emit('watch', featured)">
              <RotateCcw aria-hidden="true" />Watch again
            </button>
          </div>
          <button
            v-if="brightest"
            class="carbon-button crossing"
            @click="app.inspectEntry(brightest.flight.entry, true, brightest.receivedMs)"
          >
            <Activity aria-hidden="true" /><span
              >Brightest this minute<small
                >{{ time(brightest.receivedMs) }} · {{ magnitude(brightest.receivedMag) }} mag at
                your site</small
              ></span
            >
          </button>
          <p v-else-if="report && !searching">
            {{
              report.obscured
                ? 'All paths are hidden this minute.'
                : 'No luminous peaks this minute.'
            }}
          </p>
          <p v-else-if="options && !searching && !notice" role="status">Checking this minute…</p>
          <button v-if="!searching" class="carbon-primary" @click="search" :disabled="!options">
            <Search aria-hidden="true" />Find a meteor
          </button>
          <button v-else class="carbon-button" @click="cancelByUser">
            Cancel search · {{ minute + 1 }} / 11 · {{ progress }}%
          </button>
          <small
            >Pauses here and looks for a clear crossing anywhere in the sky, through the next ten
            minutes.</small
          >
          <p role="status" v-if="notice">
            {{ failed ? 'The calculation stopped. Try again.' : notice }}
          </p>
          <button v-if="failed || phase === 'stalled'" class="carbon-button" @click="retry">
            Retry
          </button>
        </template>
        <template v-else>
          <p>
            No shower is active in this observation. Visit the Perseids in August or the Geminids in
            December.
          </p>
          <button class="carbon-primary" @click="emit('explore')">Explore meteor showers</button>
        </template>
        <button v-if="app.restoreLabel.value" class="carbon-button" @click="emit('restore')">
          Resume private study
        </button>
      </div>
    </div>
  </aside>
</template>
<style scoped>
.crossings {
  padding: 12px;
  display: grid;
  gap: 9px;
}
.crossings .crossing {
  justify-content: start;
  gap: 10px;
  text-align: left;
  min-height: 54px;
  flex: 1;
}
.crossings .carbon-button {
  background: var(--carbon-field);
}
.crossings .crossing span {
  display: grid;
  gap: 4px;
}
.crossings .feature {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.crossings small,
.crossings p {
  margin: 0;
  color: var(--carbon-soft);
  font: 400 13px/1.4 var(--carbon-sans);
}
</style>
