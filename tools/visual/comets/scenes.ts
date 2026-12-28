import { guideScenario } from '../../../e2e/fixtures/guideScenario'
import { createScenario, openingAt } from '../../../src/scenarios'
import { ids, plate } from './geometry'
import { references } from './reference'
import { motionRange } from './motion'
import type { ScenarioSky, ScenarioOpening, ScenarioValues } from '../../../src/scenarios'
import type { Apparition } from '../../../src/astronomy/comets'
import type { NamedSite } from './observerForm'

export const names = {
  N1: 'First light',
  N2: 'A July evening',
  N3: 'Early twilight',
  N4: 'Nightfall',
  H1: 'Kelso Dunes',
  H2: 'One week later',
  M1: 'The first bend',
  M2: 'The great fan',
  M3: 'Before setting',
  M4: 'After setting',
} as const
export const groups = [
  { name: 'NEOWISE', designation: 'C/2020 F3', prefix: 'N' },
  { name: 'Hale-Bopp', designation: 'C/1995 O1', prefix: 'H' },
  { name: 'McNaught', designation: 'C/2006 P1', prefix: 'M' },
]
export const scenes = ids.map((id) => {
  const group = groups.find((g) => id.startsWith(g.prefix))!
  const { cameraAz, cameraAlt } = plate(id, 32)
  return {
    id,
    name: group.name,
    designation: group.designation,
    label: names[id],
    site: references[id].site,
    ...motionRange(id),
    view: { azimuth: cameraAz, altitude: cameraAlt, fov: 32 },
  }
})
export type Scene = Omit<(typeof scenes)[number], 'site'> & {
  site: NamedSite
  history?: Apparition
  relocation?: {
    opening: ScenarioOpening
    landscapeId: ScenarioSky['landscapeId']
    conditions: ScenarioSky['conditions']
    clouds: ScenarioValues['clouds']
    utcMs: number
  }
}
export function studyScenario(scene: Scene) {
  const basis = guideScenario()
  const saved = scene.relocation
  const { latitudeDeg, longitudeDeg, elevationM } = scene.site
  const result = createScenario({
    sky: {
      ...basis.sky,
      site: { latitudeDeg, longitudeDeg, elevationM },
      epochUtcMs: scene.startUtcMs,
      landscapeId: saved?.landscapeId ?? 'open-prairie',
      conditions: saved?.conditions ?? basis.sky.conditions,
      atmosphere: 2,
    },
    presentation: {
      ...basis.presentation,
      entries: false,
      flights: false,
      paths: false,
      enhanced: false,
      grassMotion: false,
      twinkling: false,
      appearance: 'natural',
    },
    ...(saved?.clouds && { clouds: saved.clouds }),
    opening:
      saved?.opening ?? openingAt(scene.history ? scene.anchorUtcMs : scene.startUtcMs, scene.view),
  })
  if (!result.ok) throw Error(result.issues.map((x) => x.message).join(' '))
  return result.scenario
}
