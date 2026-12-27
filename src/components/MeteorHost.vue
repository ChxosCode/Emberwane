<script setup lang="ts">
import { inject, shallowRef, ref, watch, useTemplateRef } from 'vue'
import { meteorActionsKey } from '../observer/meteorActions'
import { useCarbonWorkspace } from '../observer/carbonWorkspace'
import type { AuthoredMeteor } from '../scenarios/meteors'
import type { PlacementForm } from '../observer/meteorSchedule'
import type { FlightInspection } from '../observer/useFlightInspection'
defineProps<{ inspection: FlightInspection }>()
const actions = inject(meteorActionsKey)!
const dialog = useTemplateRef('dialog')
const review = shallowRef<(typeof import('./MeteorDialog.vue'))['default']>()
const failed = ref(false)
const rail = useCarbonWorkspace()
const restored = shallowRef<PlacementForm>()
const panel = useTemplateRef('panel')
// A separate draft per event and operation lets a marker switch leave an
// unfinished duplicate intact. Never carry a draft over a changed source.
type Parked = { source: AuthoredMeteor; duplicate: boolean; form: PlacementForm; changed: boolean }
const drafts = new Map<string, Parked>()
const formKey = (source: AuthoredMeteor, duplicate: boolean) =>
  source.id + (duplicate ? '/duplicate' : '/edit')
function updateDrafts() {
  rail.drafts.meteors = drafts.size > 0
  rail.dirty.meteors = Array.from(drafts.values()).some((draft) => draft.changed)
}
function hasChangedCopy(source: AuthoredMeteor) {
  const copy = drafts.get(formKey(source, true))
  return copy?.source === source && copy.changed
}
function park(form: PlacementForm, changed: boolean) {
  const edit = actions.state.edit
  if (!edit) return
  const source = edit.event.definition
  const key = formKey(source, edit.duplicate)
  drafts.delete(key)
  drafts.set(key, { source, duplicate: edit.duplicate, form, changed })
  updateDrafts()
}
watch(
  () => actions.state.edit,
  (edit) => {
    restored.value = undefined
    if (!edit) return
    const source = edit.event.definition
    const key = formKey(source, edit.duplicate)
    const saved = drafts.get(key)
    if (saved?.source === source) restored.value = saved.form
    drafts.delete(key)
    updateDrafts()
    rail.selected = source.id
  },
  { flush: 'sync' },
)
watch(actions.events, (events, previous) => {
  for (const [key, saved] of drafts) {
    const next = events.find((event) => event.definition.id === saved.source.id)
    if (next?.definition === saved.source) continue
    // Renaming reuses the solved trajectory. A new trajectory (or removal)
    // invalidates the source only after the change was accepted and applied.
    const prior = previous.find((event) => event.definition === saved.source)
    if (next && next.solution === prior?.solution) saved.source = next.definition
    else drafts.delete(key)
  }
  updateDrafts()
})
watch(
  () => rail.resetToken,
  () => {
    drafts.clear()
    restored.value = undefined
    updateDrafts()
  },
  { flush: 'sync' },
)
function resume() {
  const saved = Array.from(drafts.values()).at(-1)
  const event = saved && actions.events.value.find((item) => item.definition === saved.source)
  if (saved && event) actions.edit(event, saved.duplicate)
  if (!actions.state.page) actions.list(rail.selected ?? undefined)
}
defineExpose({ resume })
async function load() {
  failed.value = false
  try {
    const component = await import('./MeteorDialog.vue')
    if (!component.default) throw Error('Missing meteor dialog')
    review.value = component.default
  } catch {
    failed.value = true
  }
}
watch(
  () => actions.state.page,
  (page) => {
    if (!page) dialog.value?.close()
    else if (!dialog.value?.open) {
      dialog.value?.showModal()
      if (!review.value) void load()
    }
  },
  { flush: 'post' },
)
</script>
<template>
  <dialog
    ref="dialog"
    class="meteor-dialog ui-controls carbon-dialog carbon-surface"
    :class="{ loading: !review }"
    aria-labelledby="meteor-title"
    @cancel.prevent="panel ? panel.escape() : rail.protectDrafts(actions.cancel)"
    @click.self="panel ? panel.close() : rail.protectDrafts(actions.close)"
  >
    <component
      :is="review"
      ref="panel"
      v-if="review && actions.state.page"
      :inspection="inspection"
      :has-changed-copy="hasChangedCopy"
      :restored="restored"
      @park="park"
    />
    <div v-else-if="actions.state.page" class="load">
      <p id="meteor-title" role="status">
        {{
          failed
            ? 'The meteor controls could not load. Your sky is unchanged.'
            : 'Loading meteor controls…'
        }}
      </p>
      <button class="ui-button" @click="rail.protectDrafts(actions.close)">Cancel</button>
      <button v-if="failed" class="ui-primary" @click="load">Retry</button>
    </div>
  </dialog>
</template>
<style scoped>
.meteor-dialog.loading {
  width: min(94vw, 460px);
  padding: 0;
  pointer-events: auto;
  background: var(--carbon-panel);
}
.load {
  padding: var(--space-4);
}
.load button {
  padding-inline: var(--space-3);
  margin-right: var(--space-2);
}
</style>
