<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue'
import { Download, ChevronDown, ExternalLink } from '@lucide/vue'
import { fetchGuide, guides, requestDownload, type VisitorGuide } from '../observer/visitorGuides'

const { current } = defineProps<{ current: VisitorGuide['name'] }>()
const primary = computed(() => guides.find((g) => g.name === current)!)
const others = computed(() => guides.filter((g) => g !== primary.value))
const all = useTemplateRef('all')
const recovery = useTemplateRef('recovery')
const base = import.meta.env.BASE_URL
const expanded = ref(false)
const state = ref<'idle' | 'loading' | 'failed' | 'sent'>('idle')
const selected = shallowRef<VisitorGuide>()
const offerNewTab = ref(false)
let controller: AbortController | undefined
let timer: number | undefined
function cancel() {
  controller?.abort()
  controller = undefined
  window.clearTimeout(timer)
  state.value = 'idle'
  selected.value = undefined
  offerNewTab.value = false
}
onBeforeUnmount(cancel)

async function download(guide: VisitorGuide) {
  const retry = selected.value === guide && state.value === 'failed'
  if (selected.value === guide && state.value === 'loading') return
  cancel()
  selected.value = guide
  state.value = 'loading'
  const request = new AbortController()
  controller = request
  timer = window.setTimeout(() => request.abort(), 15_000)
  try {
    const result = await fetchGuide(guide, request.signal)
    if (request !== controller) return
    if (result instanceof Blob && !request.signal.aborted) {
      requestDownload(guide, result)
      state.value = 'sent'
    } else {
      offerNewTab.value = retry || result === 'missing'
      state.value = 'failed'
    }
  } catch {
    if (request !== controller) return
    offerNewTab.value = retry
    state.value = 'failed'
  } finally {
    if (request === controller) {
      controller = undefined
      window.clearTimeout(timer)
      if (state.value === 'sent') timer = window.setTimeout(cancel, 3000)
      if (state.value === 'failed') {
        void nextTick(() => {
          // Bring the remedy into view on short screens without stealing focus
          // from someone who has already moved on to another part of Help.
          if (all.value?.contains(document.activeElement))
            recovery.value?.scrollIntoView({ block: 'nearest' })
        })
      }
    }
  }
}
function retry() {
  if (!selected.value) return
  const guide = selected.value
  // Return keyboard focus before replacing the error controls.
  const target =
    guide === primary.value || expanded.value ? '[data-guide="' + guide.name + '"]' : '.more'
  all.value?.querySelector<HTMLButtonElement>(target)?.focus({ preventScroll: true })
  void download(guide)
}
</script>

<template>
  <div class="downloads" ref="all">
    <div class="primary">
      <button
        class="ui-button guide"
        :data-guide="primary.name"
        type="button"
        :aria-disabled="state === 'loading' && selected === primary"
        @click="download(primary)"
      >
        <Download :size="15" aria-hidden="true" /> Download {{ primary.name }} guide (.md)
      </button>
      <button
        class="ui-button more"
        type="button"
        aria-controls="other-guides"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        All guides <ChevronDown :size="14" aria-hidden="true" />
      </button>
    </div>
    <div id="other-guides" v-show="expanded">
      <button
        v-for="guide in others"
        :key="guide.name"
        class="ui-button guide"
        :data-guide="guide.name"
        type="button"
        :aria-disabled="state === 'loading' && selected === guide"
        @click="download(guide)"
      >
        <Download :size="15" aria-hidden="true" /> Download {{ guide.name }} guide (.md)
      </button>
    </div>
    <div role="status" aria-atomic="true" class="feedback">
      <span v-if="state === 'loading'">Preparing the {{ selected?.name }} guide…</span>
      <span v-else-if="state === 'sent'">{{ selected?.name }} guide sent to your browser.</span>
      <span v-else-if="state === 'failed'" class="error"
        >Could not download the {{ selected?.name }} guide. Your session is unchanged.</span
      >
    </div>
    <div ref="recovery" class="recovery" v-if="state === 'failed'">
      <button class="ui-button" type="button" @click="retry">Retry download</button>
      <template v-if="offerNewTab">
        <p>
          Keep this tab open to retain your work. The new tab starts a separate session. Choose Help
          → All guides there.
        </p>
        <a :href="base" target="_blank" rel="noopener noreferrer"
          >Open current site in a new tab <ExternalLink :size="14" aria-hidden="true"
        /></a>
      </template>
    </div>
  </div>
</template>

<style scoped>
.downloads {
  margin-block: var(--space-3);
  font-size: var(--size-note);
}
.primary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1);
  flex-wrap: wrap;
}
.guide,
.more {
  font-size: var(--size-note);
}
.guide {
  color: var(--mint);
  background: var(--selected);
  border-color: var(--selection-line);
}
.guide[aria-disabled='true'] {
  cursor: progress;
}
.more {
  background: transparent;
  color: var(--secondary);
}
.more[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
#other-guides {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: var(--space-1);
}
#other-guides button {
  background: transparent;
  border: 0;
}
.feedback:not(:empty) {
  padding-block: var(--space-2);
  color: var(--secondary);
}
.error {
  color: var(--error);
}
.recovery button {
  border-color: var(--line);
}
.recovery p {
  font-size: inherit;
  margin: var(--space-2) 0 0;
}
.recovery a {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--control-height);
  color: var(--mint);
}
@media (pointer: coarse) {
  .downloads button,
  .recovery a {
    min-height: var(--target);
  }
}
@media (max-width: 390px) {
  .primary {
    gap: 0;
  }
  .primary button {
    padding-inline: 6px;
    gap: 3px;
  }
}
</style>
