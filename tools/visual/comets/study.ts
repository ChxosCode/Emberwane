import { onBeforeUnmount, type Ref } from 'vue'
import { useSkyStudy } from '../useSkyStudy'
import { configure, settings, type Settings } from './bridge'
import { scenes, studyScenario, type Scene } from './scenes'
import { historicalSpeeds } from './historicalTime'
import { historicOpening, historyScenes } from './history'
import { dustStudy, redrawDust } from './dustStatus'
import { references } from './reference'
import { DEG } from '../../../src/astronomy/frames'

export { LunarStatus } from '../useSkyStudy'

function openingMode(phase: string | null) {
  if (phase === 'c1') return 'fixed'
  if (phase === 'c2') return 'evolving'
  if (phase === 'c22') return 'refined'
  if (phase === 'c22r') return 'refined2'
  return 'integrated'
}

// Keep the two ends of the twilight sequence in frame on a tall screen.
// N1 is an unrelated dawn reference on the opposite side of the sky.
export function twilightView() {
  return {
    ...historicOpening('neowise', 'N3').view,
    ...(innerWidth < innerHeight && { azimuth: 329 }),
  }
}

export function useStudy(canvas: Ref<HTMLCanvasElement | null>) {
  const search = new URLSearchParams(location.search)
  const id = search.get('scene')
  const phase = search.get('phase')
  // Preserve Phase B links to individual plates.
  const legacy = phase === 'b' || (!!id && !phase)
  const mode = openingMode(phase)
  const opensFan = mode === 'refined2' || mode === 'refined'
  const defaultDusk = mode === 'integrated' && !id && !search.has('comet')
  // The desktop M2 plate looks 10° to the right of the head. Frame the
  // whole opening once, keeping the head above transport on small screens.
  // Never chase an observer's camera on resize, seek or split.
  function opening(s: Scene): Scene {
    if (
      mode === 'integrated' &&
      s.history?.id === 'neowise' &&
      s.anchorUtcMs !== Date.parse(references.N1.utc)
    )
      return { ...s, view: twilightView() }
    if ((!opensFan && mode !== 'integrated') || s.anchorUtcMs !== Date.parse(references.M2.utc))
      return s
    const tangent = Math.tan((s.view.fov * DEG) / 2)
    // Include the floating lens row as well as the time controls. The head
    // sits directly over the left-hand lenses on a short phone display.
    const inset = innerWidth <= 525 ? 180 : innerHeight <= 500 ? 134 : 145
    const azimuth = Math.min(
      s.view.azimuth,
      references.M2.az + Math.atan((0.6 * tangent * innerWidth) / innerHeight) / DEG,
    )
    const altitude = Math.min(
      s.view.altitude,
      references.M2.alt + Math.atan(tangent * Math.max(0, 1 - (2 * inset) / innerHeight)) / DEG,
    )
    return { ...s, view: { ...s.view, azimuth, altitude } }
  }
  const study = useSkyStudy<Scene, Settings>(canvas, {
    initial: legacy
      ? (scenes.find((s) => s.id === id) ?? scenes.find((s) => s.id === 'H1')!)
      : opening(
          historicOpening(
            search.get('comet') ?? (opensFan ? 'mcnaught' : null),
            defaultDusk ? 'N3' : id,
          ),
        ),
    scenes: legacy ? scenes : historyScenes.map(opening),
    resetToInitial: !legacy && mode === 'integrated',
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
        : settings(mode),
    configure,
  })
  redrawDust.value = () => study.redraw()
  Object.assign(window, { cometStudy: study, dustStudy })
  onBeforeUnmount(() => {
    redrawDust.value = null
    Reflect.deleteProperty(window, 'cometStudy')
    Reflect.deleteProperty(window, 'dustStudy')
  })
  return study
}
export type Study = ReturnType<typeof useStudy>
