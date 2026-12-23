import { onBeforeUnmount, type Ref } from 'vue'
import { useSkyStudy } from '../useSkyStudy'
import { configure, legacy, studyAurora } from './bridge'
import { referenceSettings, scenes, siteOf, studyScenario, type StudyScene } from './scenes'
import type { Settings } from './settings'
export { LunarStatus } from '../useSkyStudy'

export function useStudy(canvas: Ref<HTMLCanvasElement | null>) {
  const study = useSkyStudy<StudyScene, Settings>(canvas, {
    initial: scenes.find((s) => s.id === (legacy ? 'AU02' : 'AF02'))!,
    scenes,
    siteOf,
    scenario: studyScenario,
    settings: (shot, previous) => referenceSettings(shot, previous?.method ?? (legacy ? 'B' : 'F')),
    configure(s, values) {
      configure({
        scene: s.id,
        settings: { ...values },
        anchor: siteOf(s),
        azimuth: s.view.azimuth,
        startUtcMs: s.startUtcMs,
      })
      return studyAurora()
    },
  })
  window.study = study
  onBeforeUnmount(() => {
    Reflect.deleteProperty(window, 'study')
  })
  return study
}
declare global {
  interface Window {
    study: ReturnType<typeof useStudy>
  }
}
