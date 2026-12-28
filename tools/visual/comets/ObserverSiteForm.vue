<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { siteFields } from '../../../src/observer/sharedScenario'
import { readSite, referenceSites, siteDraft, type NamedSite } from './observerForm'

const props = defineProps<{ site: NamedSite; busy: boolean }>()
const emit = defineEmits<{ apply: [site: NamedSite] }>()
const id = useId()
const applied = computed(() => siteDraft(props.site))
const draft = ref({ ...applied.value })
const result = computed(() => readSite(draft.value))
const preset = ref(result.value.id)
const changed = computed(() => siteFields.some(([key]) => draft.value[key] !== applied.value[key]))
const canCancel = computed(() => changed.value || preset.value !== result.value.id)

function reset() {
  draft.value = { ...applied.value }
  preset.value = result.value.id
}
watch(
  siteFields.map(
    ([key]) =>
      () =>
        props.site[key],
  ),
  reset,
)

function choose() {
  const example = referenceSites.find((s) => s.id === preset.value)
  if (example) draft.value = siteDraft(example.site)
  else document.getElementById(id + 'latitudeDeg')?.focus()
}

function cancelDraft(event: KeyboardEvent) {
  if (event.isComposing || !canCancel.value) return
  event.preventDefault()
  event.stopPropagation()
  reset()
}

function submit() {
  if (props.busy || !changed.value) return
  const { site, errors } = result.value
  if (!site) {
    document.getElementById(id + Object.keys(errors)[0])?.focus()
    return
  }
  if (siteFields.every(([key]) => site[key] === props.site[key])) reset()
  else emit('apply', site)
}
</script>

<template>
  <form
    class="observer-location"
    :aria-labelledby="id"
    @submit.prevent="submit"
    @keydown.esc="cancelDraft"
    novalidate
  >
    <h3 :id="id">Observer location</h3>
    <label class="select-row">
      Reference site
      <select :disabled="busy" v-model="preset" @change="choose">
        <option v-for="s of referenceSites" :key="s.id" :value="s.id">{{ s.site.name }}</option>
        <option value="custom">Custom</option>
      </select>
    </label>
    <p :id="id + 'help'">Use negative values for south and west.</p>
    <div v-for="[key, label] in siteFields" :key="key">
      <label class="select-row" :for="id + key">
        {{ label }}{{ key === 'elevationM' ? '' : ' (°)' }}
        <input
          :id="id + key"
          type="text"
          required
          :disabled="busy"
          autocomplete="off"
          spellcheck="false"
          v-model="draft[key]"
          @input="preset = 'custom'"
          :aria-invalid="!!result.errors[key]"
          :aria-describedby="
            result.errors[key] ? id + key + 'error' : key === 'elevationM' ? undefined : id + 'help'
          "
        />
      </label>
      <p v-if="result.errors[key]" class="caution" :id="id + key + 'error'">
        {{ result.errors[key] }} Last applied {{ site[key]
        }}{{ key === 'elevationM' ? ' m' : '°' }}.
      </p>
    </div>
    <div class="site-actions">
      <button type="button" class="carbon-button" @click="reset" :disabled="busy || !canCancel">
        Cancel
      </button>
      <button type="submit" class="carbon-primary" :disabled="busy || !changed">
        Apply location
      </button>
    </div>
  </form>
</template>

<style scoped>
.observer-location {
  margin: 14px 0;
}
.observer-location input {
  width: 55%;
  min-width: 0;
  min-height: var(--carbon-row);
  border: 0;
  border-radius: var(--carbon-control);
  padding: 5px 9px;
  background: var(--carbon-field);
  color: var(--carbon-text);
  font: 13px var(--carbon-mono);
  user-select: text;
}
.site-actions {
  display: flex;
  gap: 6px;
  justify-content: end;
}
.site-actions button {
  font-size: 13px;
}
@media (pointer: coarse) {
  .observer-location input {
    font-size: 16px;
  }
}
</style>
