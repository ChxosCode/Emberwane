<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { Bell, CircleAlert, CircleCheck, X } from '@lucide/vue'
import { useCloudQuality, cloudQualityLabels } from '../../observer/cloudQuality'

export interface NoticeIssue {
  id: string
  message: string
  action?: string
  resolve?: () => void
}
interface Entry {
  key: string
  message: string
  issue: boolean
  time: string
  count: number
  unread: boolean
}
const props = defineProps<{ issues: NoticeIssue[]; hidden: boolean }>()
const emit = defineEmits<{ quality: [] }>()
const quality = useCloudQuality()
const issues = computed(() => {
  const warnings = props.issues.slice()
  if (quality.unavailable)
    warnings.push({
      id: 'cloud-quality',
      message:
        cloudQualityLabels[quality.unavailable] +
        ' cloud quality unavailable. Using ' +
        cloudQualityLabels[quality.value] +
        '.',
      action: 'Review quality',
      resolve: () => emit('quality'),
    })
  return warnings
})
const dialog = useTemplateRef('dialog')
const closeButton = useTemplateRef('closeButton')
const trigger = useTemplateRef('trigger')
const entries = ref<Entry[]>([])
const opened = ref(false)
const unread = computed(() => entries.value.some((item) => item.unread))
const unresolved = computed(() =>
  issues.value.filter((issue) => !entries.value.some((entry) => entry.key === issue.id)),
)
const attention = computed(() => unread.value || !!issues.value.length)
const description = computed(
  () =>
    [
      unread.value ? 'Unread messages' : '',
      issues.value.length ? issues.value.length + ' unresolved' : '',
    ]
      .filter(Boolean)
      .join('. ') || 'No unread messages',
)
function record(message: string, id?: string) {
  if (!message) return
  const key = id ?? 'notice:' + message
  const prior = entries.value.find((e) => e.key === key)
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const entry = {
    key,
    message,
    issue: !!id,
    time,
    count: prior && prior.message === message ? prior.count + 1 : 1,
    unread: !opened.value,
  }
  entries.value = [entry, ...entries.value.filter((e) => e.key !== key)].slice(0, 50)
}
watch(
  issues,
  (current, previous) => {
    for (const issue of current)
      if (!previous?.some((old) => old.id === issue.id && old.message === issue.message))
        record(issue.message, issue.id)
  },
  { immediate: true },
)
function open() {
  trigger.value?.focus({ preventScroll: true })
  opened.value = true
  for (const item of entries.value) item.unread = false
  dialog.value?.showModal()
}
function act(issue: NoticeIssue) {
  dialog.value?.close()
  issue.resolve?.()
}
function dismiss(key?: string) {
  entries.value = entries.value.filter((item) => (key ? item.key !== key : item.unread))
  void nextTick(() => closeButton.value?.focus())
}
function issueFor(entry: Entry) {
  return issues.value.find((i) => i.id === entry.key)
}
defineExpose({ record, open })
</script>
<template>
  <button
    v-if="!hidden"
    ref="trigger"
    class="notifications"
    type="button"
    aria-label="Notifications"
    :aria-description="description"
    aria-haspopup="dialog"
    :title="'Notifications · ' + description"
    @click="open"
  >
    <Bell aria-hidden="true" /><i v-if="attention" aria-hidden="true">{{
      issues.length ? '!' : ''
    }}</i>
  </button>
  <dialog
    ref="dialog"
    class="center carbon-surface"
    aria-labelledby="notifications-title"
    @click.self="dialog?.close()"
    @close="opened = false"
  >
    <div>
      <div class="head">
        <h2 id="notifications-title">Notifications</h2>
        <button v-if="entries.length" class="carbon-button" type="button" @click="dismiss()">
          Clear read
        </button>
        <button
          ref="closeButton"
          class="carbon-icon"
          autofocus
          type="button"
          aria-label="Close notifications"
          @click="dialog?.close()"
        >
          <X />
        </button>
      </div>
      <div class="history" tabindex="0">
        <div class="pending" v-for="issue in unresolved" :key="issue.id">
          <strong>Still needs attention</strong>
          <p>{{ issue.message }}</p>
          <button v-if="issue.action" class="carbon-button" type="button" @click="act(issue)">
            {{ issue.action }}
          </button>
        </div>
        <p v-if="!entries.length && !issues.length" class="empty">
          No notifications yet. Updates and warnings from this session will appear here.
        </p>
        <article v-for="entry in entries" :key="entry.key">
          <component
            :is="entry.issue && issueFor(entry) ? CircleAlert : CircleCheck"
            :size="17"
            aria-hidden="true"
          />
          <div>
            <small
              >{{ entry.time }}{{ entry.count > 1 ? ' · ' + entry.count + ' times' : ''
              }}{{
                entry.issue ? (issueFor(entry) ? ' · Needs attention' : ' · No longer active') : ''
              }}</small
            >
            <p>{{ entry.message }}</p>
            <button
              v-if="issueFor(entry)?.action"
              type="button"
              class="carbon-button"
              @click="act(issueFor(entry)!)"
            >
              {{ issueFor(entry)?.action }}
            </button>
          </div>
          <button
            class="carbon-icon"
            type="button"
            :aria-label="'Dismiss ' + entry.message"
            @click="dismiss(entry.key)"
          >
            <X />
          </button>
        </article>
      </div>
    </div>
  </dialog>
</template>
<style scoped>
.notifications {
  position: relative;
}
.notifications i {
  display: grid;
  place-content: center;
  font: 700 11px/1 var(--carbon-sans);
  background: var(--carbon-main);
  color: var(--carbon-ink);
  position: absolute;
  border-radius: 50%;
  top: 4px;
  right: 5px;
  width: 8px;
  height: 8px;
  box-shadow: 0 0 0 2px var(--carbon-deep);
}
.notifications i:not(:empty) {
  width: 14px;
  height: 14px;
  top: 1px;
  right: 1px;
  background: var(--carbon-warning);
}
dialog.center {
  inset: auto;
  top: max(var(--carbon-gap), var(--visible-top));
  right: max(var(--carbon-gap), env(safe-area-inset-right));
  margin: 0;
  padding: 0;
  width: min(368px, 100vw - 2 * var(--carbon-gap));
  max-height: none;
  border: 0;
  box-shadow: var(--carbon-shadow);
  background: var(--carbon-panel);
  border-radius: var(--carbon-radius);
  overflow: hidden;
  pointer-events: auto;
}
.center::backdrop {
  background: transparent;
}
.center > div {
  max-height: calc(100dvh - 2 * var(--carbon-gap) - var(--visible-top) - var(--visible-bottom));
  display: flex;
  flex-direction: column;
}
.head {
  display: flex;
  align-items: center;
  padding: 7px 7px 7px 14px;
  border-bottom: 1px solid var(--carbon-line);
}
h2 {
  font-size: 16px;
  font-weight: 580;
  margin: 0 auto 0 0;
}
.history {
  overflow: auto;
  overscroll-behavior: contain;
}
.empty,
.pending {
  padding: 17px;
  color: var(--carbon-soft);
}
article {
  padding: 12px 7px 12px 14px;
  display: flex;
  gap: 9px;
  align-items: flex-start;
}
article + article,
.pending + article,
.pending + .pending {
  border-top: 1px solid var(--carbon-line);
}
article > svg {
  flex: none;
  margin-top: 2px;
}
article > div {
  flex: 1;
  overflow-wrap: anywhere;
}
article > button {
  margin-block: -6px;
}
p {
  margin: 2px 0 0;
}
small,
.head .carbon-button {
  font-size: 12.5px;
  color: var(--carbon-soft);
}
.history .carbon-button {
  background: var(--carbon-field);
  margin-top: 8px;
}
</style>
