import { onBeforeUnmount, type Ref } from 'vue'
import { useSkyStudy } from '../useSkyStudy'
import { configure, settings, type Settings } from './bridge'
import { scenes, studyScenario, type Scene } from './scenes'
import { historicalSpeeds } from './historicalTime'
import { historicOpening, historyScenes } from './history'

export { LunarStatus } from '../useSkyStudy'

export function useStudy(canvas: Ref<HTMLCanvasElement | null>) {
  const search = new URLSearchParams(location.search)
  const id = search.get('scene')
  // Preserve Phase B links to individual plates.
  const legacy = search.get('phase') === 'b' || (!!id && !search.has('phase'))
  const study = useSkyStudy<Scene, Settings>(canvas, {
    initial: legacy
      ? (scenes.find((s) => s.id === id) ?? scenes.find((s) => s.id === 'H1')!)
      : historicOpening(search.get('comet'), id),
    scenes: legacy ? scenes : historyScenes,
    siteOf: (s) => s.site,
    scenario: studyScenario,
    openingUtc: (s) => s.relocation?.utcMs ?? s.anchorUtcMs,
    endUtc: (s) => s.endUtcMs,
    replayAtRate: true,
    ...(!legacy && { rates: historicalSpeeds }),
    settings: (s, prev) =>
      prev
        ? {
            ...prev,
            freeze: false,
            hold: s.relocation && prev.hold?.kind === 'appearance' ? prev.hold : null,
            follow: !!s.relocation && prev.follow,
          }
        : settings(search.get('phase') === 'c1' ? 'fixed' : 'evolving'),
    configure,
  })
  Object.assign(window, { cometStudy: study })
  onBeforeUnmount(() => Reflect.deleteProperty(window, 'cometStudy'))
  return study
}
export type Study = ReturnType<typeof useStudy>
