<script setup lang="ts">
import { research } from '../../exploration/research'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Diamond,
  Ellipsis,
  Telescope,
  ScanSearch,
} from '@lucide/vue'
import { computed, inject, nextTick, ref, useTemplateRef } from 'vue'
import { composeKey } from '../../observer/compositionAccess'
import { frameShortcut } from '../../observer/openingSession'
import { magnitude } from '../../observer/measurements'
import { meteorActionsKey, type MeteorEdit } from '../../observer/meteorActions'
import type { AuthoredSky } from '../../observer/authoredSky'
import { overlaps, offsetText } from '../../observer/meteorSchedule'
import type { AuthoredId } from '../../scenarios/meteors'
import { meteorLimit } from '../../scenarios/validation'
import type { CompositionEntry } from './compositionTrack'

const props = defineProps<{
  item: CompositionEntry
  items: readonly CompositionEntry[]
  compact: boolean
  sky: AuthoredSky
}>()
const emit = defineEmits<{
  select: [id: AuthoredId]
  watch: []
  returned: [id: AuthoredId | null]
}>()
const actions = inject(meteorActionsKey)!
const compose = inject(composeKey)
const index = computed(() => props.items.findIndex((it) => it.id === props.item.id))
const previous = computed(() => props.items[index.value - 1])
const next = computed(() => props.items[index.value + 1])
const info = computed(() => actions.visible(props.item.event.solution))
const issue = computed(() => {
  const { event } = props.item
  const present = actions.sourcePresent(event)
  return [
    info.value.reason || info.value.warning,
    event.entry.utcMs < (actions.epoch() ?? -Infinity) && 'Before observation start.',
    overlaps(event, props.sky, present) && 'Overlaps another meteor.',
    event.definition.role === 'replacement' &&
      !present &&
      'Original excluded by current shower settings.',
  ]
    .filter(Boolean)
    .join(' ')
})
const more = ref(false)
const moreButton = useTemplateRef('moreButton')
const heading = useTemplateRef('heading')
const tools = useTemplateRef('tools')
const error = ref('')
function edit(command: MeteorEdit) {
  error.value = ''
  if (!actions.fromNavigator(props.item.event, command, (id) => emit('returned', id)))
    error.value = actions.state.error || 'This meteor has changed. Select it again.'
}
function collapse() {
  if (!more.value) return false
  more.value = false
  moreButton.value?.focus({ preventScroll: true })
  return true
}
async function toggle() {
  if (collapse()) return
  more.value = true
  await nextTick()
  tools.value?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
}
function play() {
  if (info.value.reason) return
  actions.play(props.item.event)
  emit('watch')
}
defineExpose({ collapse, focus: () => heading.value?.focus({ preventScroll: true }) })
</script>

<template>
  <article class="chosen-meteor" :class="{ expanded: more }" aria-label="Selected authored meteor">
    <div class="identity">
      <Diamond :size="17" aria-hidden="true" fill="currentColor" />
      <div>
        <h3 ref="heading" tabindex="-1">
          <bdi>{{ item.name }}</bdi>
        </h3>
        <small
          >{{ item.event.shower.name }} ·
          {{ item.event.definition.role === 'replacement' ? 'Replacement' : 'Addition' }} ·
          Thermal</small
        >
      </div>
    </div>
    <slot />
    <dl class="facts">
      <div>
        <dt>Entry UTC</dt>
        <dd>
          <time
            :datetime="new Date(item.event.entry.utcMs).toISOString()"
            :title="item.facts.stamp"
            >{{ item.facts.stamp.slice(11, -4) }}</time
          >
        </dd>
      </div>
      <div>
        <dt>Schedule</dt>
        <dd v-if="item.event.definition.time.kind === 'relative'">
          From start
          <span class="offset">{{ offsetText(item.event.definition.time.offsetMs) }}</span>
        </dd>
        <dd v-else>Fixed UTC</dd>
      </div>
      <div>
        <dt>Mass</dt>
        <dd>{{ item.mass }}</dd>
      </div>
      <div>
        <dt>Location</dt>
        <dd>{{ item.event.definition.placement ? 'Relocated' : 'Original' }}</dd>
      </div>
    </dl>
    <p v-if="issue" class="issue">{{ issue }}</p>
    <button
      v-if="research"
      class="carbon-button edit"
      type="button"
      aria-label="Edit timing and location"
      @click="edit('edit')"
    >
      <Clock :size="16" aria-hidden="true" />Edit timing &amp; location<ChevronRight
        :size="15"
        aria-hidden="true"
      />
    </button>
    <div v-if="more || !research" ref="tools" class="more-actions">
      <button
        v-if="research && compose"
        class="carbon-button"
        type="button"
        :disabled="!!info.reason"
        @click="compose({ event: item.event })"
      >
        {{ frameShortcut }}
      </button>
      <template v-if="research"
        ><button type="button" class="carbon-button" @click="edit('rename')">Rename</button>
        <button
          type="button"
          class="carbon-button"
          :disabled="items.length >= meteorLimit"
          @click="edit('duplicate')"
        >
          Duplicate
        </button>
        <button type="button" class="carbon-button" @click="edit('remove')">
          {{ item.event.definition.role === 'replacement' ? 'Restore original' : 'Remove' }}
        </button>
        <button v-if="actions.state.undo" type="button" class="carbon-button" @click="actions.undo">
          Undo meteor change
        </button>
      </template>
      <details>
        <summary>Details</summary>
        <p>{{ item.facts.stamp }} · {{ item.facts.body }}</p>
        <p v-if="item.facts.order">Simultaneous entry · {{ item.facts.order }}</p>
        <p v-for="line in item.facts.details" :key="line">{{ line }}</p>
        <p v-if="info.mag != null">Brightest received · {{ magnitude(info.mag) }} mag</p>
      </details>
    </div>
    <p v-if="error" class="issue" role="alert">{{ error }}</p>
    <div class="actions">
      <button
        type="button"
        class="carbon-primary"
        :disabled="!!info.reason"
        :aria-description="issue || item.facts.label"
        @click="play"
      >
        <Telescope :size="16" aria-hidden="true" />{{
          actions.flights() ? 'Watch' : 'Enable flights and watch'
        }}
      </button>
      <button
        type="button"
        class="carbon-button inspect"
        :aria-description="item.facts.label"
        @click="actions.inspect(item.event)"
      >
        <ScanSearch :size="16" aria-hidden="true" />{{ research ? 'Inspect' : 'Replay' }}
      </button>
      <button
        v-if="research"
        type="button"
        ref="moreButton"
        class="carbon-icon"
        aria-label="More meteor actions"
        :aria-expanded="more"
        @click="toggle"
      >
        <Ellipsis :size="18" aria-hidden="true" />
      </button>
    </div>
    <div class="neighbors" v-if="compact && items.length > 1">
      <button
        type="button"
        v-if="previous"
        class="carbon-button"
        :aria-label="'Previous meteor · ' + previous.facts.label"
        @click="emit('select', previous.id)"
      >
        <ChevronLeft :size="15" aria-hidden="true" /><bdi>{{ previous.name }}</bdi>
      </button>
      <button
        type="button"
        v-if="next"
        class="carbon-button following"
        :aria-label="'Next meteor · ' + next.facts.label"
        @click="emit('select', next.id)"
      >
        <bdi>{{ next.name }}</bdi><ChevronRight :size="15" aria-hidden="true" />
      </button>
    </div>
  </article>
</template>

<style scoped>
.chosen-meteor {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  overflow-wrap: anywhere;
}
.identity,
.actions,
.neighbors,
.more-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.identity {
  padding: 16px;
  gap: 12px;
}
.identity svg {
  flex: none;
}
.identity h3 {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.35px;
  color: var(--carbon-text);
  margin: 0;
}
.identity small,
dt,
p {
  font-size: 13px;
  color: var(--carbon-soft);
}
.facts {
  display: block;
  margin: 0;
  padding: 8px 16px;
}
.facts > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  line-height: 1.4;
  padding-block: 7px;
  flex-wrap: wrap;
}
dt,
dd {
  margin: 0;
}
dd {
  margin-left: auto;
  text-align: right;
  font-size: 14px;
  font-weight: 500;
}
time,
.offset {
  font: 500 13px var(--carbon-mono);
}
.issue {
  margin: 4px 16px 10px;
  color: var(--carbon-warning);
}
.edit {
  align-self: stretch;
  margin: 4px 7px 10px;
  text-align: left;
}
.edit svg:last-child {
  margin-left: auto;
}
.actions {
  border-top: 1px solid var(--carbon-line);
  padding: 10px 16px;
  margin-top: auto;
  flex-wrap: wrap;
}
.actions button:not(.carbon-icon) {
  flex: 1;
}
.actions .inspect {
  background: var(--carbon-field);
}
.actions button:disabled,
.more-actions button:disabled {
  color: var(--carbon-soft);
  background: var(--carbon-field);
  opacity: 0.7;
}
.more-actions {
  flex-wrap: wrap;
  padding: 7px 8px;
  gap: 2px;
  border-top: 1px solid var(--carbon-line);
}
.more-actions details {
  width: 100%;
  padding: 0 10px;
}
.more-actions summary {
  padding: 7px 0;
  cursor: pointer;
}
.more-actions p {
  margin: 4px 0;
}
.neighbors {
  border-top: 1px solid var(--carbon-line);
  justify-content: space-between;
  padding: 0 4px;
}
.neighbors button {
  font-size: 13px;
  min-width: 0;
  max-width: 50%;
  gap: 4px;
}
.neighbors button bdi {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.following {
  margin-left: auto;
}
@media (max-width: 939px), (max-height: 600px) {
  .identity {
    padding: 9px 14px;
  }
  .facts {
    padding: 6px 14px;
  }
  .facts > div {
    padding-block: 2px;
  }
  .facts dd {
    font-size: 13px;
  }
  .actions {
    padding: 4px 10px;
  }
  .edit {
    margin-block: 0;
  }
  .edit,
  .neighbors button {
    min-height: 44px;
  }
}
@media (max-height: 500px) and (min-width: 560px) {
  /* Keep Watch, Inspect and adjacent entries in view in short landscape.
     The marker timeline remains available with More. */
  .chosen-meteor:not(.expanded) :deep(.sequence) {
    display: none;
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 112px), 1fr));
    gap: 5px;
    border-top: 1px solid var(--carbon-line);
    border-bottom: 1px solid var(--carbon-line);
  }
  .facts > div {
    display: block;
  }
  dd {
    text-align: left;
  }
}
</style>
