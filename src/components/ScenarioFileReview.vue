<script setup lang="ts">
import { weatherLabel } from '../observer/observationWeather'
import { computed, inject, ref, useTemplateRef, watch } from 'vue'
import { composeKey } from '../observer/compositionAccess'
import { sharingDraft, sharedScenario, siteFields, canOmitAurora } from '../observer/sharedScenario'
import { Check, ChevronDown, Download, MapPin } from '@lucide/vue'
import { compassDirection } from '../observer/activityReadings'
import { conditionsSummary } from '../observer/conditionPresets'
import type { ScenarioLibraryController } from '../observer/libraryTypes'
import { modelLabels } from '../observer/plot'
import { scenarioFileReview, scenarioStamp } from '../observer/scenarioFileReview'
import { resolveTime } from '../scenarios'
import { maxTitleLength, scenarioTitleError } from '../scenarios/file'
import { structureLabels } from '../simulation/fragmentation/settings'
import { materialProfiles } from '../simulation/materials'
import { showerName } from './workspaceLabels'

const { library } = defineProps<{ library: ScenarioLibraryController }>()
defineEmits<{ choose: [] }>()
const exporting = computed(() => library.page === 'exportFile')
const compose = inject(composeKey)
const saved = computed(() => library.filePreview?.scenario)
const draft = ref(saved.value && sharingDraft(saved.value))
const checked = ref<string[]>([])
watch(saved, (s) => {
  draft.value = s && sharingDraft(s)
})
const proposed = computed(() =>
  saved.value && draft.value && exporting.value ? sharedScenario(saved.value, draft.value) : null,
)
const scenario = computed(() => proposed.value?.scenario ?? saved.value)
watch(
  () => [
    draft.value?.alternate,
    draft.value?.omit,
    draft.value?.latitudeDeg,
    draft.value?.longitudeDeg,
    draft.value?.elevationM,
  ],
  () => {
    checked.value = []
    if (draft.value) draft.value.view = null
  },
)
function preview(event: MouseEvent) {
  // WebKit leaves clicked buttons unfocused. Give the nested preview a return target.
  if (event.currentTarget instanceof HTMLButtonElement)
    event.currentTarget.focus({ preventScroll: true })
  const file = proposed.value?.scenario
  if (!file) return
  compose?.({
    file,
    accept(view, report) {
      if (!draft.value || file !== proposed.value?.scenario) return
      draft.value.view = { ...view }
      checked.value = report
    },
  })
}
const review = computed(() => scenario.value && scenarioFileReview(scenario.value))
const changedOpening = computed(() => {
  const current = library.workingOpeningUtcMs
  const source = saved.value
  if (
    !source ||
    current === null ||
    current === resolveTime(source.sky.epochUtcMs, source.opening.time)
  )
    return ''
  return scenarioStamp(current)
})
const titleError = computed(() => (exporting.value ? scenarioTitleError(library.fileTitle) : ''))
const location = useTemplateRef('location')
// Describe only what will actually be exported. Moving the observer does
// not move meteor sources or a retained creative aurora's original anchor.
const locationScope = computed(() => {
  if (!proposed.value?.scenario) return ''
  const places = ['observer site']
  if (review.value?.authored) places.push('original meteor sources')
  if (review.value?.aurora?.anchor) places.push('aurora anchor')
  return places.join(' · ')
})
const disclosure = computed(() =>
  [
    !proposed.value?.issue && 'file-coordinates',
    exporting.value && library.fileChanged && 'saved-comparison',
    scenario.value?.clouds && 'cloud-disclosure',
    review.value?.aurora && 'aurora-disclosure',
    review.value?.aurora?.anchor && 'aurora-anchor',
    !exporting.value && review.value?.authored && 'included-meteors',
    review.value?.authored && 'meteor-disclosure',
    'file-consequences',
  ]
    .filter(
      (key) =>
        !!key &&
        (!proposed.value?.issue || key === 'file-consequences' || key === 'saved-comparison'),
    )
    .join(' '),
)

// Enter on the title dismisses the phone keyboard and reveals the disclosure.
// Downloading always takes a separate deliberate action.
function reviewLocation(event?: KeyboardEvent) {
  if (event && (event.isComposing || titleError.value)) return
  location.value?.focus({ preventScroll: true })
  location.value?.scrollIntoView({ block: 'start' })
}
const camera = computed(() => {
  if (!scenario.value) return ''
  const { azimuth, altitude, fov } = scenario.value.opening.view
  const bearing = Number(azimuth.toFixed(2)) % 360
  return (
    compassDirection(bearing) +
    ' · ' +
    bearing +
    '° azimuth · ' +
    Number(altitude.toFixed(2)) +
    '° altitude · ' +
    Number(fov.toFixed(2)) +
    '° field of view'
  )
})
</script>

<template>
  <div class="file-review">
    <div v-if="library.error" class="problem">
      <p role="alert">{{ library.error }}</p>
      <div class="buttons">
        <button v-if="exporting || scenario" :disabled="library.busy" @click="library.retry()">
          Retry
        </button>
        <button v-if="!exporting" :disabled="library.busy" @click="$emit('choose')">
          Choose another file
        </button>
        <button @click="library.back()">Cancel</button>
      </div>
    </div>
    <template v-else-if="scenario && review">
      <div class="review-content">
        <h3 v-if="exporting">Saved version</h3>
        <p v-if="exporting && library.fileChanged" id="saved-comparison" class="warning">
          <template v-if="changedOpening">
            File opening · {{ review.opening }}<br />
            Working opening · {{ changedOpening }}<br />
          </template>
          <template v-else>The saved version differs from your current or autosaved sky.</template>
          Your current changes are excluded.
        </p>
        <div v-if="exporting" class="field">
          <label for="file-title">{{
            library.guided ? 'Observation title' : 'Scenario title'
          }}</label>
          <input
            id="file-title"
            v-model="library.fileTitle"
            class="ui-field"
            dir="auto"
            enterkeyhint="done"
            autocomplete="off"
            :maxlength="maxTitleLength"
            :readonly="library.busy"
            :aria-invalid="!!titleError"
            :aria-describedby="titleError ? 'file-title-error' : 'file-title-hint'"
            @keydown.enter="reviewLocation"
          />
          <p v-if="titleError" id="file-title-error" role="alert">{{ titleError }}</p>
          <p v-else id="file-title-hint">Changing the title here only affects the file.</p>
        </div>
        <div v-else>
          <h3 data-file-summary tabindex="-1" dir="auto">{{ library.filePreview?.title }}</h3>
          <p class="compatible">
            <Check :size="15" aria-hidden="true" /> Compatible with this version
          </p>
        </div>
        <div class="opening">
          <strong
            >{{
              showerName(scenario.sky.shower.id, scenario.sky.exploration?.activity === 'seasonal')
            }}
            · {{ review.landscape }}</strong
          >
          <p v-if="scenario.sky.exploration">
            {{ scenario.sky.exploration.name }} · {{ scenario.sky.exploration.zone }}
          </p>
          <p>{{ review.opening }}</p>
          <p>
            {{ modelLabels[scenario.sky.model] }} ·
            {{ scenario.opening.autoplay ? 'Plays' : 'Paused' }} at {{ scenario.opening.rate }}×
          </p>
          <p>{{ camera }}</p>
          <p v-if="scenario.clouds" id="cloud-disclosure">
            Clouds · {{ weatherLabel(scenario.clouds) }} · Seed {{ scenario.clouds.seed }}. Weather
            follows the observer location.
          </p>
        </div>
        <p id="file-consequences" v-if="exporting">
          Private experiments, studies and unfinished edits stay out of the file.
        </p>
        <p id="file-consequences" v-else>
          Opening this file replaces your current observation. Save a new observation afterward to
          keep it in this browser.
        </p>
        <div
          v-if="!proposed?.issue"
          ref="location"
          class="location"
          role="group"
          aria-labelledby="file-location"
          tabindex="-1"
        >
          <strong id="file-location">
            <MapPin :size="15" aria-hidden="true" /> Included location
          </strong>
          <p id="file-coordinates">
            <span class="ui-sr-only">Latitude </span>{{ review.latitude }} ·
            <span class="ui-sr-only">Longitude </span>{{ review.longitude }} ·
            <span class="ui-sr-only">Elevation </span>{{ review.elevation }}
          </p>
          <p v-if="exporting">Anyone with this file can see the exact location.</p>
        </div>
        <div v-if="exporting && draft && saved" class="sharing">
          <label class="choice"
            ><input type="checkbox" v-model="draft.alternate" />Choose another location</label
          >
          <template v-if="draft.alternate">
            <p>
              Only this file changes. Meteors and any creative aurora stay in place. Some may leave
              the view or fall below the horizon.
            </p>
            <div class="site-inputs">
              <label class="field" v-for="[key, label] in siteFields" :key="key">
                {{ label }}
                <input
                  class="ui-field"
                  :aria-label="label"
                  inputmode="text"
                  v-model="draft[key]"
                  :aria-invalid="!!proposed?.errors[key]"
                  :aria-describedby="proposed?.errors[key] ? 'share-' + key : undefined"
                />
                <span v-if="proposed?.errors[key]" :id="'share-' + key" role="alert">{{
                  proposed.errors[key]
                }}</span>
              </label>
            </div>
            <p>
              Use negative values for south and west. A different site cannot guarantee anonymity.
            </p>
          </template>
          <label v-if="canOmitAurora(saved)" class="choice">
            <input type="checkbox" v-model="draft.omit" />Exclude inactive aurora settings and
            anchor from this file
          </label>
          <p v-if="draft.omit">
            This copy will have no saved aurora. The original keeps every setting.
          </p>
          <p v-if="proposed?.issue" role="alert">{{ proposed.issue }}</p>
        </div>
        <template v-if="!proposed?.issue">
          <div
            v-if="review.aurora && scenario.aurora"
            class="location"
            role="group"
            aria-labelledby="included-aurora"
          >
            <strong id="included-aurora">Aurora</strong>
            <p id="aurora-disclosure">
              {{ review.aurora.preset }} ·
              {{ scenario.aurora.enabled ? 'On' : 'Off, settings included' }} ·
              {{ review.aurora.placement }}
            </p>
            <p v-if="review.aurora.anchor" id="aurora-anchor" class="warning">
              This file includes the exact aurora anchor, which can reveal an earlier location.
              <span class="coordinates">
                <span class="ui-sr-only">Latitude </span>{{ review.aurora.anchor.latitude }} ·
                <span class="ui-sr-only">Longitude </span>{{ review.aurora.anchor.longitude }} ·
                <span class="ui-sr-only">Elevation </span>{{ review.aurora.anchor.elevation }}
              </span>
            </p>
          </div>
          <div
            v-if="review.authored"
            role="group"
            class="meteors"
            aria-labelledby="included-meteors"
          >
            <strong id="included-meteors">Authored meteors</strong>
            <p>{{ review.authored.summary }}</p>
            <p v-if="review.authored.relocated">
              {{ review.authored.relocated }} with custom entry coordinates
            </p>
            <p id="meteor-disclosure" class="warning">
              The file includes meteor names, applied settings and exact entry coordinates. Original
              sources can reveal an earlier location even after you move a meteor or change sites.
            </p>
            <details>
              <summary>
                Review included meteors <ChevronDown :size="15" aria-hidden="true" />
              </summary>
              <ol>
                <li v-for="(event, i) in review.authored.events" :key="i">
                  <strong
                    ><bdi>{{ event.label }}</bdi></strong
                  >
                  <p>{{ event.rule }} · {{ event.body }}</p>
                  <p v-for="line in event.details" :key="line">{{ line }}</p>
                </li>
              </ol>
            </details>
          </div>
          <div v-if="exporting && compose && !library.demo" class="sharing">
            <p v-if="draft?.view">Opening camera reviewed for this file.</p>
            <details v-if="checked.length">
              <summary>Framing report</summary>
              <p v-for="(text, index) in checked" :key="index">{{ text }}</p>
            </details>
            <p v-else-if="draft?.alternate">Preview to check the new view before downloading.</p>
          </div>
          <div v-if="review.warnings.length || review.fast || review.authored?.fast">
            <p v-if="review.warnings.length" class="warning">{{ review.warnings.join(' · ') }}</p>
            <p v-if="review.authored?.fast" class="warning">
              {{ scenario.opening.autoplay ? 'Autoplay hides' : 'Playing at this speed hides' }}
              {{ review.fast ? 'generated and authored' : 'authored' }} flights. Pause or slow to 1×
              to watch them.
            </p>
            <p v-else-if="review.fast" class="warning">
              {{ scenario.opening.autoplay ? 'Autoplay hides' : 'Playing at this speed hides' }}
              {{ modelLabels[scenario.sky.model] }} flights. Pause or slow to 1× to see them.
            </p>
          </div>
          <details>
            <summary>
              {{ library.guided ? 'Observation details' : 'Scenario details' }}
              <ChevronDown :size="15" aria-hidden="true" />
            </summary>
            <dl>
              <dt>Observation start</dt>
              <dd>{{ review.start }}</dd>
              <dt>Opening time</dt>
              <dd v-if="scenario.opening.time.kind === 'relative'">
                {{ scenario.opening.time.offsetMs }} ms from start
              </dd>
              <dd v-else>Fixed UTC</dd>
              <dt>Sky conditions</dt>
              <dd>{{ conditionsSummary(scenario.sky.conditions) }}</dd>
              <dt>{{ review.authored ? 'Generated minimum mass' : 'Minimum mass' }}</dt>
              <dd>{{ scenario.sky.minimumMg }} mg</dd>
              <template v-if="scenario.sky.model !== 'empirical'">
                <dt>Material</dt>
                <dd>
                  {{
                    scenario.sky.profile === 'population'
                      ? 'Population defaults'
                      : materialProfiles[scenario.sky.profile].name
                  }}
                </dd>
              </template>
              <template v-if="scenario.sky.model === 'thermal'">
                <dt>Breakup</dt>
                <dd>
                  {{
                    scenario.sky.structure === 'population'
                      ? 'Population defaults'
                      : structureLabels[scenario.sky.structure]
                  }}
                </dd>
              </template>
              <dt>Simulation seed</dt>
              <dd>{{ scenario.sky.seed }}</dd>
              <dt>Observer seed</dt>
              <dd>{{ scenario.sky.conditions.observerSeed }}</dd>
              <template v-if="scenario.aurora">
                <dt>Aurora seed</dt>
                <dd>{{ scenario.aurora.seed }}</dd>
                <dt>Aurora brightness</dt>
                <dd>{{ Math.round(scenario.aurora.brightness * 100) }}%</dd>
                <dt>Aurora colors</dt>
                <dd>{{ scenario.aurora.palette === 'custom' ? 'Custom palette' : 'Simulated' }}</dd>
              </template>
            </dl>
          </details>
        </template>
      </div>
      <div v-if="exporting" class="file-locations" role="group" aria-label="File locations">
        <template v-if="locationScope">
          <div>
            <strong><MapPin :size="14" aria-hidden="true" /> Exact coordinates</strong>
            <p>{{ locationScope }}</p>
          </div>
          <button aria-label="Review locations" type="button" @click="reviewLocation()">
            Review
          </button>
        </template>
        <p v-else>{{ proposed?.issue }}</p>
      </div>
      <div class="buttons">
        <button :disabled="library.busy" @click="library.back()">Cancel</button>
        <button
          v-if="exporting && compose && !library.demo"
          :disabled="!proposed?.scenario || library.busy"
          class="ui-button"
          aria-label="Preview shared sky"
          @click="preview"
        >
          Preview
        </button>
        <button
          v-if="exporting"
          class="ui-primary"
          :disabled="library.busy || !!titleError || !proposed?.scenario"
          :aria-describedby="disclosure"
          @click="proposed?.scenario && library.downloadFile(draft)"
        >
          <Download :size="16" aria-hidden="true" /> Download file
        </button>
        <button
          v-else
          class="ui-primary"
          :disabled="library.busy"
          :aria-describedby="disclosure"
          @click="library.openFile()"
        >
          Open sky
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.sharing {
  display: grid;
  gap: var(--space-2);
}
.site-inputs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 118px), 1fr));
  gap: var(--space-2);
}
.choice {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--target);
  cursor: pointer;
}
.choice input {
  flex: none;
  width: 18px;
  height: 18px;
}
.meteors {
  display: grid;
  gap: var(--space-1);
  overflow-wrap: anywhere;
}
.meteors ol {
  margin: 0;
  padding-inline-start: var(--space-5);
  user-select: text;
}
.meteors li {
  margin-block: var(--space-3);
  color: var(--secondary);
  font-size: var(--size-note);
}
.meteors strong {
  color: var(--text);
  font-weight: 550;
}
.meteors .warning {
  margin-block: var(--space-1);
}
.review-content,
.field,
.problem {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}
.file-review {
  min-height: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.4;
}
.review-content {
  overflow: auto;
  scrollbar-width: thin;
  overscroll-behavior: contain;
  padding: var(--inset);
  scroll-padding-block: 10px;
}
.review-content p {
  color: var(--secondary);
}
.review-content .warning {
  background: color-mix(in srgb, var(--carbon-warning) 9%, var(--panel));
  color: var(--carbon-warning);
  padding: 9px 10px;
  border-radius: 4px;
}
.review-content .sharing:empty {
  display: none;
}
.review-content .field .ui-field[aria-invalid='true'] {
  background: #402a1c;
  color: #ffe7ba;
}

.field {
  gap: var(--space-1);
}
.field label,
.location strong {
  color: var(--action-hover);
  font-weight: 500;
}
.field input {
  min-height: var(--target);
  font-size: 16px;
  user-select: text;
}
h3 {
  font-weight: 550;
  font-size: var(--size-section);
  margin: 0;
}
.compatible,
.location strong,
summary,
.buttons {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.compatible,
summary {
  color: var(--mint);
}
p {
  margin: 0;
  font-size: var(--size-note);
  line-height: 1.4;
}
.opening,
.location {
  display: grid;
  gap: var(--space-1);
  align-content: start;
  font-variant-numeric: tabular-nums;
}
.opening {
  background: var(--rest);
  border-radius: var(--radius-control);
  padding: var(--space-3);
}
.opening strong,
#file-coordinates {
  color: var(--text);
  font-size: var(--size-section);
  font-weight: 500;
}
#file-coordinates,
.coordinates {
  display: block;
  overflow-wrap: anywhere;
  user-select: text;
}
.warning {
  color: var(--action-hover);
}
[role='alert'] {
  color: var(--error);
  font-size: var(--size-body);
}
details {
  border-block: 1px solid var(--line);
}
summary {
  min-height: var(--target);
  justify-content: space-between;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}
details[open] svg {
  transform: rotate(180deg);
}
dl {
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  margin: 0 0 var(--space-3);
  gap: var(--space-1) var(--space-2);
  font-size: var(--size-note);
  color: var(--secondary);
}
dd {
  color: var(--text);
}
.buttons {
  flex: none;
  padding: 8px var(--inset);
  background: var(--carbon-deep);
  border-top: 1px solid var(--line);
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
}
.file-locations {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 7px var(--inset);
  border-top: 1px solid var(--line);
  background: var(--rest);
  flex: none;
  font-size: var(--size-note);
}
.file-locations strong {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
}
.file-locations button {
  background: var(--selected);
  flex: none;
}
.file-locations > p {
  color: var(--carbon-warning);
}
.file-review > .buttons button:first-child {
  margin-right: auto;
}
.file-review .buttons button {
  padding-inline: 8px;
  font-size: 13px;
  font-weight: 550;
}

button {
  min-height: var(--target);
  padding-inline: var(--space-3);
}
svg {
  flex: none;
}
@container library (max-width:355px) {
  .file-review .buttons button {
    padding-inline: 6px;
  }
  .file-review .buttons svg {
    display: none;
  }
}
@media (max-height: 450px) {
  .review-content {
    gap: 8px;
  }
  .buttons,
  .file-locations {
    padding-block: 4px;
  }
}
/* If the pinned controls would leave less than a full field, let the
   location disclosure and Download scroll into view together. */
@media (max-height: 300px) {
  .file-review {
    display: block;
    overflow: auto;
  }
}
:root[data-short-keyboard] .file-review {
  display: block;
  overflow: auto;
}
</style>
