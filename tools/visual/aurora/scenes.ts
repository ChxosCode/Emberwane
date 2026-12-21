import { guideScenario } from '../../../e2e/fixtures/guideScenario'
import { lightingReferences } from '../../../e2e/fixtures/lighting'
import type { LandscapeId } from '../../../src/landscapes/registry'
import { exampleObservation } from '../../../src/observer/examples'
import type { View } from '../../../src/observer/view'
import { createScenario, openingAt } from '../../../src/scenarios'
import { nightUtc } from '../scenes'
import type { Form, SceneId } from './settings'

export interface StudyScene {
  readonly id: SceneId
  readonly name: string
  readonly detail: string
  readonly form: Form
  readonly seed: number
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

// These are deliberately placed visual studies, independent of any geomagnetic
// prediction. Reuse the V11 and V12 winter site and instant for matched views.
export const scenes: readonly StudyScene[] = [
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

/** A normal, validated sky with no study fields in the scenario. In D02 the
 * shower epoch and relative fireball time must stay anchored to the original. */
export function studyScenario(scene: StudyScene, landscapeId = scene.landscape) {
  const { id, startUtcMs } = scene
  const basis = id === 'AU08' ? lightingReferences.D02() : guideScenario()
  const result = createScenario({
    sky: {
      ...basis.sky,
      site: id === 'AU06' ? exampleObservation('galaxy').site : basis.sky.site,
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
