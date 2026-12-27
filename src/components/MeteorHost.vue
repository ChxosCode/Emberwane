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
// A separate draft per event and operation lets a marker switch leave an
// unfinished duplicate intact. Never carry a draft over a changed source.
type Parked = { source: AuthoredMeteor; duplicate: boolean; form: PlacementForm }
const drafts = new Map<string, Parked>()
const formKey = (source: AuthoredMeteor, duplicate: boolean) =>
  source.id + (duplicate ? '/duplicate' : '/edit')
function park(form: PlacementForm) {
  const edit = actions.state.edit
  if (!edit) return
  const source = edit.event.definition
  const key = formKey(source, edit.duplicate)
  drafts.delete(key)
  drafts.set(key, { source, duplicate: edit.duplicate, form })
  rail.drafts.meteors = true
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
    rail.drafts.meteors = drafts.size > 0
    rail.selected = source.id
  },
  { flush: 'sync' },
)
watch(actions.events, (events) => {
  for (const [key, saved] of drafts) {
    if (!events.some((event) => event.definition === saved.source)) drafts.delete(key)
  }
  rail.drafts.meteors = drafts.size > 0
})
watch(
  () => rail.resetToken,
  () => {
    drafts.clear()
    restored.value = undefined
    rail.drafts.meteors = false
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
    @cancel.prevent="actions.cancel"
    @click.self="actions.close"
  >
    <component
      :is="review"
      v-if="review && actions.state.page"
      :inspection="inspection"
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
      <button class="ui-button" @click="actions.close">Cancel</button>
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
