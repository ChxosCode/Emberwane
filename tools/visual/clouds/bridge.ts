import type { Settings } from './weather'

// Shared by this isolated viewer and its study-only render pass.
export let current: { settings: Settings; startUtcMs: number } | undefined
export function configure(startUtcMs: number, settings: Settings) {
  current = { startUtcMs, settings: { ...settings } }
}
