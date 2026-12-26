import { onBeforeUnmount, type Ref } from 'vue'
import { useSkyStudy } from '../useSkyStudy'
import { configure } from './bridge'
import { initialSettings, scenes, scenario, site, type CloudScene } from './scenes'
import { type Settings } from './weather'
import { auroraDisplay } from '../../../src/renderer/aurora'
import { defaults } from '../aurora/settings'
import { interactionStudy, artStudy, directStudy, lightingStudy } from './weather'
import { directOpening } from './directControls'

export function useCloudStudy(canvas: Ref<HTMLCanvasElement | null>) {
  const shot = scenes.find((s) => s.source === 'AF02')!
  const curtain = auroraDisplay({
    ...defaults,
    revision: 1,
    ...(interactionStudy && { enabled: true }),
    motionOriginUtcMs: shot.startUtcMs,
    placement: { kind: 'oval' },
    seed: 222,
    kp: 3,
    form: 'curtain',
  })
  const initial = interactionStudy
    ? scenes.find((s) => s.id === 'CL44')!
    : directStudy && !artStudy
      ? scenes.find((s) => s.id === 'CL22')!
      : lightingStudy
        ? scenes.find((s) => s.id === 'CL02')!
        : scenes[0]!
  const study = useSkyStudy<CloudScene, Settings>(canvas, {
    initial,
    awaitFlight: (s) => s.id === 'CL52',
    ...(directStudy && {
      openingUtc: artStudy ? (s: CloudScene) => s.startUtcMs + s.peakMs : directOpening,
    }),
    scenes,
    siteOf: site,
    scenario,
    settings: initialSettings,
    configure(s, values) {
      configure(s.startUtcMs, values, site(s).elevationM, s.id)
      return s.source === 'AF02' ? curtain : null
    },
  })
  window.cloudStudy = study
  onBeforeUnmount(() => {
    Reflect.deleteProperty(window, 'cloudStudy')
  })
  return study
}
declare global {
  interface Window {
    cloudStudy: ReturnType<typeof useCloudStudy>
  }
}
