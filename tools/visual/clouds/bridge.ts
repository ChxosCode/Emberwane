import { interactionStudy } from './weather'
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

// A second paused render borrows the same scene for one synchronous draw.
// Never mutate the reactive study settings or advance its transport.
export function withRightCandidate(draw: () => void) {
  const primary = current!
  current = {
    ...primary,
    settings: {
      ...primary.settings,
      ...(interactionStudy
        ? { treatment: primary.settings.treatmentOther }
        : { art: primary.settings.artOther }),
    },
  }
  try {
    draw()
  } finally {
    current = primary
  }
}
