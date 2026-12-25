import { lightingPeakMs, lightingReferences } from '../e2e/fixtures/lighting'
import { createScenario, openingAt, type ScenarioValues } from '../src/scenarios'
import { reviewSavedSky } from '../src/scenarios/file'
import { referenceAurora, type AuroraConfig } from '../src/simulation/aurora/config'
import { scenes, studyScenario } from '../tools/visual/aurora/scenes'

export function file(title: string, values: ScenarioValues) {
  const parsed = createScenario(values)
  if (!parsed.ok) throw Error(JSON.stringify(parsed.issues))
  return reviewSavedSky(title, parsed.scenario)
}

export function curtains(id: 'AF02' | 'AF11' | 'AF12', changes: Partial<AuroraConfig> = {}) {
  const scene = scenes.find((s) => s.id === id)!
  const { sky, presentation } = studyScenario(scene)
  const creative = id === 'AF12'
  return file(scene.name, {
    sky: { ...sky, conditions: { ...sky.conditions, observerSeed: 9 } },
    presentation: { ...presentation, twinkling: null, grassMotion: null },
    opening: openingAt(scene.startUtcMs + scene.peakMs, scene.view),
    aurora: {
      ...referenceAurora(creative ? 'creative' : 'curtain'),
      enabled: true,
      kp: scene.kp!,
      seed: scene.seed,
      ...(creative && {
        placement: {
          kind: 'creative' as const,
          anchor: sky.site,
          bearingDeg: 180,
          distanceKm: 122,
        },
      }),
      ...changes,
    },
  })
}

// Peak controls use integer UTC for the portable opening. Do not round the
// trajectories or change the relative event's epoch to start the replay.
export function overlap(id: 'D02' | 'D08', leadMs: number, changes: Partial<ScenarioValues> = {}) {
  const { sky, presentation, opening, meteors } = lightingReferences[id]()
  return file(id, {
    sky,
    presentation,
    meteors: meteors!,
    opening: openingAt(lightingPeakMs - leadMs, opening.view),
    aurora: {
      ...referenceAurora(),
      enabled: true,
      seed: 150,
      placement: { kind: 'creative', anchor: sky.site, bearingDeg: 0, distanceKm: 122 },
    },
    ...changes,
  })
}
