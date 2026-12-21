import { guideScenario } from '../../../e2e/fixtures/guideScenario'
import { lightingReferences } from '../../../e2e/fixtures/lighting'
import type { ObserverSite } from '../../../src/astronomy/earth'
import type { LandscapeId } from '../../../src/landscapes/registry'
import { exampleObservation } from '../../../src/observer/examples'
import type { View } from '../../../src/observer/view'
import { createScenario, openingAt } from '../../../src/scenarios'
import { nightUtc } from '../scenes'
import { defaults, type Form, type Method, type SceneId, type Settings } from './settings'

export interface StudyScene {
  readonly id: SceneId
  readonly name: string
  readonly detail: string
  readonly form: Form
  readonly seed: number
  readonly site?: ObserverSite
  readonly kp?: number
  readonly landscape: LandscapeId
  readonly view: Readonly<View>
  readonly startUtcMs: number
  /** Offset from the scene opening to the matched still, including fractional UTC. */
  readonly peakMs: number
}

const prairie = 'open-prairie'
const valley = 'mountain-valley'
const view = (azimuth: number, altitude: number, fov = 72) => ({ azimuth, altitude, fov })
const night = { startUtcMs: Date.parse(nightUtc) - 8000, peakMs: 8000 }
const double = exampleObservation('watch').epochUtcMs + 4033
const alaska = { latitudeDeg: 61, longitudeDeg: -148, elevationM: 100 }
const fairbanks = { latitudeDeg: 64.8, longitudeDeg: -147.7, elevationM: 130 }
const midnight = { startUtcMs: Date.UTC(2026, 11, 14, 10), peakMs: 8000 }
const chicago = { startUtcMs: Date.UTC(2026, 11, 14, 8, 1), peakMs: 8000 }

// Locations describe the simulated sky, not the illustrated landscape.
// AF06 and AF07 differ in activity alone. AF11 repeats AU07's meteor.
const simulation: readonly StudyScene[] = [
  {
    id: 'AF01',
    name: 'Quiet Arctic night',
    detail: 'Look north for a distant arc. Compare the sky with the aurora off.',
    form: 'arc',
    site: alaska,
    kp: 1,
    seed: 1729,
    landscape: prairie,
    view: view(20, 10),
    ...midnight,
  },
  {
    id: 'AF02',
    name: 'Northern curtains',
    detail:
      'Follow a fold across the northern sky in Alaska. Compare F with the staged B curtains.',
    form: 'curtain',
    site: alaska,
    kp: 3,
    seed: 222,
    landscape: prairie,
    view: view(20, 26),
    ...midnight,
  },
  {
    id: 'AF03',
    name: 'Active Alaska',
    detail: 'Watch the bands south of Fairbanks. Look for changes in individual folds.',
    form: 'active',
    site: fairbanks,
    kp: 2,
    seed: 150,
    landscape: valley,
    view: view(202, 30),
    ...midnight,
  },
  {
    id: 'AF04',
    name: 'Overhead corona',
    detail: 'Look along the magnetic field, then turn to see the same curtains from below.',
    form: 'corona',
    site: fairbanks,
    kp: 2,
    seed: 222,
    landscape: valley,
    view: view(202, 80, 84),
    ...midnight,
  },
  {
    id: 'AF05',
    name: 'Southern lights',
    detail: 'Face the southern oval during a dark July night near Macquarie Island.',
    form: 'curtain',
    site: { latitudeDeg: -54.5, longitudeDeg: 158.95, elevationM: 20 },
    kp: 4,
    seed: 1729,
    landscape: prairie,
    view: view(194, 24),
    startUtcMs: Date.UTC(2026, 6, 14, 13),
    peakMs: 8000,
  },
  {
    id: 'AF06',
    name: 'Quiet Chicago',
    detail: 'Little or no aurora is expected here. Compare with the same sky in AF07.',
    form: 'storm',
    kp: 1,
    seed: 770,
    landscape: prairie,
    view: view(4, 28),
    ...chicago,
  },
  {
    id: 'AF07',
    name: 'Chicago storm',
    detail: 'Compare with AF06. Stronger geomagnetic activity moves the oval closer to Chicago.',
    form: 'storm',
    kp: 9,
    seed: 770,
    landscape: prairie,
    view: view(4, 28),
    ...chicago,
  },
  {
    id: 'AF08',
    name: 'Mountain horizon',
    detail:
      'Check where the lower edge disappears behind the ridge. Switch to Open Prairie for a clear horizon.',
    form: 'curtain',
    site: { latitudeDeg: 58, longitudeDeg: -151, elevationM: 50 },
    kp: 3,
    seed: 864,
    landscape: valley,
    view: view(18, 14),
    ...midnight,
  },
  {
    id: 'AF09',
    name: 'Moonlit aurora',
    detail: 'Look for changes in contrast near the almost full Moon.',
    form: 'active',
    site: alaska,
    kp: 5,
    seed: 1729,
    landscape: valley,
    view: view(207, 40),
    startUtcMs: Date.UTC(2024, 11, 14, 10),
    peakMs: 8000,
  },
  {
    id: 'AF10',
    name: 'Evolution',
    detail: 'Try 60× playback. Pause to resolve fine rays or jump ahead ten minutes.',
    form: 'active',
    site: alaska,
    kp: 3,
    seed: 311,
    landscape: prairie,
    view: view(20, 34),
    ...midnight,
  },
  {
    id: 'AF11',
    name: 'Geminid crossing',
    detail:
      'Look near center at 4.2 seconds. Set seed 311 to move the bright fold off the faint Geminid.',
    form: 'curtain',
    kp: 9,
    seed: 61,
    landscape: prairie,
    view: view(350, 49),
    ...chicago,
    peakMs: 4196,
  },
  {
    id: 'AF12',
    name: 'Creative storm',
    detail:
      'A fictional southern curtain over the valley. Compare the brightest folds with the dark lanes.',
    form: 'storm',
    kp: 9,
    seed: 770,
    landscape: valley,
    view: view(180, 34),
    ...night,
  },
]

// These are deliberately placed visual studies, independent of any geomagnetic
// prediction. Reuse the V11 and V12 winter site and instant for matched views.
export const scenes: readonly StudyScene[] = [
  ...simulation,
  {
    id: 'AU01',
    seed: 1729,
    name: 'Quiet arc',
    detail: 'Follow the pale lower edge above the lone oak.',
    form: 'arc',
    landscape: prairie,
    view: view(180, 8),
    ...night,
  },
  {
    id: 'AU02',
    seed: 1729,
    name: 'Draped curtains',
    detail: 'Watch the folds deepen and fine rays emerge above the grass.',
    form: 'curtain',
    landscape: prairie,
    view: view(180, 24),
    ...night,
  },
  {
    id: 'AU03',
    seed: 864,
    name: 'Between ridges',
    detail: 'Trace the curtain through gaps between the firs and over the saddle.',
    form: 'curtain',
    landscape: valley,
    view: view(120, 22),
    ...night,
  },
  {
    id: 'AU04',
    seed: 1823,
    name: 'Active bands',
    detail: 'Follow a bright fold along the band as quieter regions drift.',
    form: 'active',
    landscape: valley,
    view: view(120, 28),
    ...night,
  },
  {
    id: 'AU05',
    seed: 1729,
    name: 'Overhead corona',
    detail: 'Turn beneath the converging rays, then follow them to the horizon.',
    form: 'corona',
    landscape: valley,
    view: view(180, 88, 84),
    ...night,
  },
  {
    id: 'AU06',
    seed: 701,
    name: 'Milky Way',
    detail: 'Look for the dark lanes of the Milky Way over northern Chile.',
    form: 'curtain',
    landscape: prairie,
    view: view(100, 51),
    startUtcMs: exampleObservation('galaxy').epochUtcMs - 8000,
    peakMs: 8000,
  },
  {
    id: 'AU07',
    seed: 311,
    name: 'Faint Geminid',
    detail: 'Look near the center at 4.2 seconds. Replay with the aurora off.',
    form: 'curtain',
    landscape: prairie,
    view: view(350, 49),
    startUtcMs: Date.UTC(2026, 11, 14, 8, 1),
    peakMs: 4196,
  },
  {
    id: 'AU08',
    seed: 150,
    name: 'Twin fireballs',
    detail: 'Bright flash at 4.3 seconds. Turn east to see the ground light up.',
    form: 'curtain',
    landscape: prairie,
    view: view(0, 16),
    startUtcMs: double,
    peakMs: 1797235288297.2683 - double,
  },
  {
    id: 'AU09',
    seed: 1729,
    name: 'Moonlight',
    detail: 'Check the glow near the Moon and the Geminid at 8 seconds.',
    form: 'arc',
    landscape: valley,
    view: view(261, 40, 42),
    startUtcMs: exampleObservation('moonlit').epochUtcMs,
    peakMs: 7991,
  },
  {
    id: 'AU10',
    seed: 770,
    name: 'Auroral storm',
    detail: 'Look for distinct layers and dark openings in the brightest regions.',
    form: 'storm',
    landscape: valley,
    view: view(180, 34),
    ...night,
  },
]

export function referenceSettings(scene: StudyScene, method: Method): Settings {
  return {
    ...defaults,
    method,
    form: scene.form,
    seed: scene.seed,
    placement: scene.id.startsWith('AU') || scene.id === 'AF12' ? 'creative' : 'oval',
    kp: scene.kp ?? defaults.kp,
  }
}

export function siteOf(scene: StudyScene) {
  return scene.site ?? exampleObservation(scene.id === 'AU06' ? 'galaxy' : 'watch').site
}

/** A normal, validated sky with no study fields in the scenario. In D02 the
 * shower epoch and relative fireball time must stay anchored to the original. */
export function studyScenario(scene: StudyScene, landscapeId = scene.landscape) {
  const { id, startUtcMs } = scene
  const basis = id === 'AU08' ? lightingReferences.D02() : guideScenario()
  const result = createScenario({
    sky: {
      ...basis.sky,
      site: siteOf(scene),
      epochUtcMs: id === 'AU08' ? basis.sky.epochUtcMs : Math.floor(startUtcMs / 1000) * 1000,
      landscapeId,
      conditions: {
        ...basis.sky.conditions,
        azimuthDeg: id === 'AU09' ? 265 : basis.sky.conditions.azimuthDeg,
      },
    },
    presentation: {
      ...basis.presentation,
      flights: id !== 'AU01' && id !== 'AU06',
      entries: false,
      paths: false,
      enhanced: false,
      twinkling: false,
      grassMotion: false,
    },
    ...(basis.meteors && { meteors: basis.meteors }),
    opening: openingAt(startUtcMs, scene.view),
  })
  if (!result.ok) throw Error(result.issues.map((issue) => issue.message).join(' '))
  return result.scenario
}
