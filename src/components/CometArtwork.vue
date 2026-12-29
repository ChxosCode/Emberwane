<script setup lang="ts">
import { useId } from 'vue'
import type { ExampleId } from '../observer/examples'

defineProps<{ example: ExampleId }>()
const gradient = useId()
</script>

<template>
  <svg width="76" height="55" viewBox="0 0 76 55" aria-hidden="true">
    <defs>
      <linearGradient :id="gradient" x1="0" x2="1" y1="1" y2="0">
        <stop stop-color="#fff4dc" />
        <stop offset=".58" stop-color="#fce4cc" stop-opacity=".41" />
        <stop offset="1" stop-color="#f1dbc5" stop-opacity="0" />
      </linearGradient>
    </defs>
    <rect width="76" height="55" rx="3" fill="#151d2e" />
    <path d="M11 12h1m22 3h1m-7 29h1m22-10h1m13 9h1M9 32h1m46-17h1" stroke="#90a1ba" />
    <g :fill="'url(#' + gradient + ')'">
      <template v-if="example === 'cometHaleBopp'">
        <path d="M18 40Q39 17 72 29Q36 30 18 40" />
        <path d="M18 40Q29 18 53 3Q34 19 18 40" fill="#86c6fc" opacity=".75" />
      </template>
      <template v-else-if="example === 'cometMcnaught'">
        <path d="M18 40C8 18 34 2 69 15C53 14 22 20 18 40" />
        <path d="M17 39L35 4L24 31L53 6L29 30L68 15Z" opacity=".45" />
      </template>
      <template v-else>
        <path d="M18 40Q39 4 67 9Q44 11 18 40" />
        <path d="M18 40Q33 21 64 17Q46 27 18 40" opacity=".6" />
      </template>
    </g>
    <circle cx="18" cy="40" r="4" fill="#f9f4dc" opacity=".12" />
    <circle cx="18" cy="40" r="1.6" fill="#fff6ea" />
  </svg>
</template>
