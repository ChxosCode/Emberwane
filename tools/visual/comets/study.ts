import { onBeforeUnmount, type Ref } from 'vue'
import { useSkyStudy } from '../useSkyStudy'
import { configure, settings, type Settings } from './bridge'
import { scenes, studyScenario, type Scene } from './scenes'

export { LunarStatus } from '../useSkyStudy'

export function useStudy(canvas: Ref<HTMLCanvasElement | null>) {
  const id = new URLSearchParams(location.search).get('scene')
  const study = useSkyStudy<Scene, Settings>(canvas, {
    initial: scenes.find((s) => s.id === id) ?? scenes.find((s) => s.id === 'H1')!,
    scenes,
    siteOf: (s) => s.site,
    scenario: studyScenario,
    openingUtc: (s) => s.anchorUtcMs,
    endUtc: (s) => s.endUtcMs,
    replayAtRate: true,
    settings: (_s, prev) => (prev ? { ...prev, freeze: false } : settings()),
    configure: (s, v) => configure(s.id, v),
  })
  Object.assign(window, { cometStudy: study })
  onBeforeUnmount(() => Reflect.deleteProperty(window, 'cometStudy'))
  return study
}
export type Study = ReturnType<typeof useStudy>
