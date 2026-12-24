import type { Settings } from './weather'

// Shared by this isolated viewer and its study-only render pass.
export let current: { settings: Settings; startUtcMs: number; elevationM: number } | undefined
export function configure(startUtcMs: number, settings: Settings, elevationM: number) {
  current = { startUtcMs, elevationM, settings: { ...settings } }
}
