import type { ObserverSite } from '../../../src/astronomy/earth'
import { exampleObservation } from '../../../src/observer/examples'
import { auroraDisplay } from '../../../src/renderer/aurora'
import { defaults, type Form, type SceneId, type Settings } from './settings'

interface Configuration {
  settings: Settings
  scene: SceneId
  anchor: ObserverSite
  azimuth: number
  startUtcMs: number
}

// Only the local study build imports this module. The QA page mounts the real
// controls at the ordinary Geminid opening and uses a deliberately bright fold.
export const legacy =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('legacy')
export let configuration: Configuration = {
  settings: { ...defaults, method: legacy ? 'B' : 'F', placement: 'creative', brightness: 1.65 },
  scene: 'AU02',
  anchor: exampleObservation('watch').site,
  azimuth: 349,
  startUtcMs: Date.UTC(2026, 11, 14, 8, 1, 20),
}
// Echo the staging distances of the 9E comparisons. Attach them to the
// opening site and bearing so camera turns never drag the curtain along.
const distances: Record<Form, number> = {
  arc: 415,
  curtain: 231,
  active: 177,
  corona: 25,
  storm: 122,
}
function distanceKm(scene: SceneId, form: Form) {
  if (form === 'curtain') {
    if (scene === 'AU03') return 351
    if (scene === 'AU06' || scene === 'AU07') return 122
  }
  if (form === 'arc' && scene === 'AU09') return 120
  return distances[form]
}
function native({ settings, scene, anchor, azimuth, startUtcMs }: Configuration) {
  const { method, placement, ...values } = settings
  if (method !== 'F') return null
  return auroraDisplay({
    revision: 1,
    motionOriginUtcMs: startUtcMs,
    ...values,
    placement:
      placement === 'oval'
        ? { kind: 'oval' }
        : {
            kind: 'creative',
            anchor,
            bearingDeg: azimuth,
            distanceKm: distanceKm(scene, settings.form),
          },
  })
}
let current = native(configuration)
export function studyAurora() {
  return current
}
export function configure(next: Configuration) {
  configuration = next
  current = native(next)
}
const observers = new Set<(time: number) => void>()
export function onTime(update: (utcMs: number) => void) {
  observers.add(update)
  return () => observers.delete(update)
}
export function presented(utcMs: number) {
  for (const update of observers) update(utcMs)
}
