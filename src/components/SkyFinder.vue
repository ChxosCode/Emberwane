<script setup lang="ts">
import { ChevronRight, LocateFixed, Scan, Search, X } from '@lucide/vue'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useCelestial, type SkyChoice } from '../observer/useCelestial'
import PanelClose from './PanelClose.vue'

const nav = useCelestial()
const finder = useTemplateRef('finder')
const query = useTemplateRef('query')
const matches = useTemplateRef('matches')
const current = ref(0)
const results = computed(() => (nav.findOpen ? nav.results : []))
const browsing = computed(() => !nav.query.trim())
const emit = defineEmits<{ chosen: [] }>()

function position(item: SkyChoice) {
  if (item.status !== 'Above horizon' || item.azimuthDeg === null || item.altitudeDeg === null)
    return item.status
  return (Math.round(item.azimuthDeg) % 360) + '° az · ' + Math.round(item.altitudeDeg) + '° up'
}

watch(
  () => nav.findOpen,
  (open) => {
    if (!open) {
      finder.value?.close()
      return
    }
    nav.query = ''
    current.value = 0
    matches.value?.scrollTo(0, 0)
    finder.value?.showModal()
    query.value?.focus()
  },
  { flush: 'post' },
)
watch(
  () => nav.query,
  () => {
    current.value = 0
    matches.value?.scrollTo(0, 0)
  },
)

function choose(result: SkyChoice, navigate = false) {
  finder.value?.close()
  nav.findOpen = false
  if (!navigate) nav.select(result.id)
  else if (result.canFrame) nav.frame(result.id)
  else nav.center(result.id)
  emit('chosen')
}

// Each result has two distinct actions. Arrow keys browse the list, Tab
// reaches the camera action without traversing two stops per result.
function browse(event: KeyboardEvent) {
  if (event.isComposing) return
  const typing = document.activeElement === query.value
  if (typing && event.key === 'Enter') {
    event.preventDefault()
    const first = results.value[0]
    if (first) choose(first)
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    nav.findOpen = false
    return
  }
  if (!results.value.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  const step = event.key === 'ArrowDown' ? 1 : -1
  const end = results.value.length - 1
  const next = typing ? (step === 1 ? 0 : end) : current.value + step
  if (next < 0 || next > end) query.value?.focus()
  else matches.value?.querySelectorAll<HTMLButtonElement>('[data-option]')[next]?.focus()
}
function clearQuery() {
  nav.query = ''
  query.value?.focus()
}
</script>

<template>
  <dialog
    ref="finder"
    aria-labelledby="finder-title"
    @cancel.prevent="nav.findOpen = false"
    @click.self="nav.findOpen = false"
    @keydown.stop="browse"
  >
    <section>
      <PanelClose label="Close Find in sky" class="close" @click="nav.findOpen = false" />
      <h2 id="finder-title">Find in sky</h2>
      <div class="search ui-field ui-focus">
        <Search :size="17" aria-hidden="true" />
        <input
          ref="query"
          v-model="nav.query"
          type="search"
          autofocus
          aria-label="Search sky"
          aria-controls="sky-results"
          aria-describedby="finder-hint"
          autocomplete="off"
          autocapitalize="off"
          :spellcheck="false"
          placeholder="Name, label or HIP ID"
        />
        <button
          v-if="nav.query"
          type="button"
          class="ui-icon"
          aria-label="Clear search"
          @click="clearQuery"
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <p id="finder-hint">
        Select for details
        <span><LocateFixed :size="14" aria-hidden="true" /> Center</span>
        <span><Scan :size="14" aria-hidden="true" /> Frame</span>
      </p>
      <div ref="matches" id="sky-results" aria-label="Sky results" role="region">
        <p v-if="!results.length" class="empty" role="status">
          No matches. Try a star, planet, constellation or HIP number.
        </p>
        <template v-else>
          <div v-if="browsing" class="section-title">Looking toward {{ nav.centerRegion }}</div>
          <div v-else class="section-title" role="status">
            Showing {{ results.length }} {{ results.length === 1 ? 'match' : 'matches' }}
          </div>
          <template v-for="(result, i) in results" :key="result.id">
            <h3 v-if="browsing && result.group && results[i - 1]?.group !== result.group">
              {{ result.group }}
            </h3>
            <div class="result" @focusin="current = i">
              <button
                class="select-object"
                data-option
                type="button"
                :aria-label="result.name"
                :aria-describedby="'sky-result-' + i"
                :tabindex="current === i ? 0 : -1"
                @click="choose(result)"
              >
                <span class="name">{{ result.name }}</span>
                <span class="subtitle" :id="'sky-result-' + i">
                  <span>{{ result.subtitle }}</span>
                  <span v-if="result.status" class="status">{{ position(result) }}</span>
                </span>
                <ChevronRight :size="16" aria-hidden="true" />
              </button>
              <button
                v-if="result.canFrame || result.canCenter"
                class="aim ui-icon"
                type="button"
                :aria-label="(result.canFrame ? 'Frame ' : 'Center ') + result.name"
                :title="(result.canFrame ? 'Frame ' : 'Center ') + result.name"
                :tabindex="current === i ? 0 : -1"
                @click="choose(result, true)"
              >
                <Scan v-if="result.canFrame" aria-hidden="true" />
                <LocateFixed v-else aria-hidden="true" />
              </button>
              <span v-else class="unavailable" aria-hidden="true"></span>
            </div>
          </template>
        </template>
      </div>
    </section>
  </dialog>
</template>

<style scoped>
dialog {
  --control-height: var(--target);
  --finder-height: min(650px, 92dvh - 2px, var(--dialog-limit) - 2px);
  width: min(486px, 94vw);
  max-height: calc(var(--finder-height) + 2px);
  /* Keep the input stationary as the matching list shrinks. */
  margin-block: calc((var(--available-height) - var(--finder-height) - 2px) / 2) auto;
  pointer-events: auto;
  overflow: hidden;
  text-shadow: none;
}
section {
  display: flex;
  flex-direction: column;
  max-height: var(--finder-height);
  padding: var(--space-5);
}
.search {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-2);
  color: var(--secondary);
  padding: 0 0 0 var(--space-3);
}
input {
  background: none;
  border: 0;
  padding: 0 var(--space-2) 0 0;
  height: var(--target);
  font: inherit;
  color: var(--text);
  flex: 1;
  min-width: 0;
}
input::placeholder {
  color: var(--muted);
}
input::-webkit-search-cancel-button {
  display: none;
}
#finder-hint {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
  padding-block: var(--space-2);
  font-size: var(--size-note);
}
#finder-hint span {
  white-space: nowrap;
}
#finder-hint svg {
  vertical-align: -2px;
  color: var(--mint);
}
#sky-results {
  overflow: auto;
  scrollbar-width: thin;
  overscroll-behavior: contain;
  border-top: 1px solid var(--line);
  scroll-padding-block: var(--space-2);
}
h3,
.section-title {
  margin: var(--space-3) var(--space-2) var(--space-1);
  font-weight: 500;
  font-size: var(--size-note);
  color: var(--mint);
}
.section-title {
  color: var(--secondary);
  font-weight: 400;
}
.result {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  border-radius: var(--radius-control);
}
.result:hover,
.result:focus-within {
  background: var(--rest);
}
.select-object {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px;
  align-items: center;
  justify-items: start;
  gap: 2px var(--space-2);
  text-align: left;
  padding: var(--space-2);
  border-radius: var(--radius-control);
  overflow-wrap: anywhere;
}
.name {
  font-weight: 500;
  font-size: var(--size-section);
}
.subtitle {
  width: 100%;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px var(--space-2);
  color: var(--secondary);
  font-size: var(--size-note);
}
.status {
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}
.select-object svg {
  grid-column: 2;
  grid-row: 1 / 3;
  color: var(--muted);
}
.aim {
  background: var(--rest);
  color: var(--mint);
}
.aim svg {
  width: 19px;
  height: 19px;
}
.aim:hover {
  background: var(--selected);
}
.unavailable {
  width: var(--target);
  visibility: hidden;
}
.empty {
  text-align: center;
  padding: var(--space-5);
}
@media (max-width: 480px), (max-height: 460px) {
  section {
    padding: var(--space-3);
  }
  h2 {
    min-height: 32px;
    line-height: 32px;
    margin-bottom: var(--space-2);
  }
  .close {
    top: 6px;
    right: var(--space-2);
  }
}
@media (max-width: 480px), (max-height: 460px), (pointer: coarse) {
  input {
    font-size: 16px;
  }
}
@media (max-height: 380px) {
  #finder-hint {
    display: none;
  }
  #sky-results {
    margin-top: var(--space-2);
  }
}
/* In a short visual viewport keep the input, Close and a complete result
   available together. The dialog retains its name and search instructions. */
:root[data-short-keyboard] section,
:root[data-short-keyboard] .empty {
  padding: var(--space-2);
}
:root[data-short-keyboard] .close {
  top: var(--space-2);
  right: var(--space-2);
}
:root[data-short-keyboard] .search {
  margin-right: calc(var(--target) + var(--space-1));
}
:root[data-short-keyboard] h2,
:root[data-short-keyboard] #finder-hint {
  display: none;
}
:root[data-short-keyboard] #sky-results {
  margin-top: var(--space-1);
}
:root[data-short-keyboard] .section-title {
  margin-block: 2px;
}
:root[data-short-keyboard] .select-object {
  min-height: var(--target);
  padding-block: var(--space-1);
}
</style>
