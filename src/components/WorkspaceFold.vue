<script setup lang="ts">
import { inject } from 'vue'
import { Minus, ChevronDown } from '@lucide/vue'
import { foldKey } from '../observer/carbonWorkspace'
import { useShortcuts } from '../observer/shortcuts'
const shortcuts = useShortcuts()
const folded = inject(foldKey)!
</script>
<template>
  <button
    class="cw-fold carbon-icon"
    :aria-keyshortcuts="shortcuts ? 'K' : undefined"
    type="button"
    :aria-label="folded ? 'Reopen panel' : 'Fold panel'"
    :aria-expanded="!folded"
    :title="folded ? 'Reopen panel' : 'Fold panel'"
    @click="folded = !folded"
  >
    <ChevronDown v-if="folded" aria-hidden="true" /><Minus v-else aria-hidden="true" />
  </button>
</template>
