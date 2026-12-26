import type { Settings } from './weather'

// Shared by this isolated viewer and its study-only render pass.
export let current:
  { sceneId: string; settings: Settings; startUtcMs: number; elevationM: number } | undefined
export function configure(
  startUtcMs: number,
  settings: Settings,
  elevationM: number,
  sceneId = '',
) {
  current = { sceneId, startUtcMs, elevationM, settings: { ...settings } }
}
