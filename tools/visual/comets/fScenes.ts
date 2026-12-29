// Build portable skies in a tooling-only Vite process. Both capture paths
// consume the same astronomy inputs and the Phase A rectilinear framing.
import { openingAt } from '../../../src/scenarios'
import { reviewSavedSky } from '../../../src/scenarios/file'
import { defaultClouds } from '../../../src/simulation/clouds/config'
import { editClouds } from '../../../src/simulation/clouds/edit'
import { plate, ids, type Field } from './geometry'
import { historicOpening } from './history'
import { studyScenario, type Scene } from './scenes'
import { references, type PlateId } from './reference'

export type Treatment = 'reference' | 'urban' | 'valley' | 'cloud' | 'gap'

export function observation(id: PlateId, fov: Field, treatment: Treatment = 'reference') {
  const source = historicOpening(null, id)
  const { site, anchorUtcMs: utcMs } = source
  const { cameraAz: azimuth, cameraAlt: altitude } = plate(id, fov)
  const view = { azimuth, altitude, fov }
  const conditions = { ...studyScenario(source).sky.conditions }
  if (treatment === 'urban') conditions.skyMag = 17
  const direction = { azimuthDeg: references[id].az, altitudeDeg: references[id].alt }
  const elapsed = utcMs - source.startUtcMs
  let clouds
  if (treatment === 'cloud' || treatment === 'gap') {
    clouds = editClouds(
      { ...defaultClouds('clear'), enabled: true },
      { kind: 'place', type: 'cloud', direction, drift: false, radius: 0.65 },
      elapsed,
      site.elevationM,
    )
    if (treatment === 'gap')
      clouds = editClouds(
        clouds,
        { kind: 'place', type: 'clearing', direction, drift: false, radius: 1.3 },
        elapsed,
        site.elevationM,
      )
  }
  const scene: Scene = {
    ...source,
    view,
    relocation: {
      utcMs,
      opening: openingAt(utcMs, view),
      conditions,
      clouds,
      landscapeId: treatment === 'valley' ? 'mountain-valley' : 'open-prairie',
    },
  }
  const key = id + '-' + fov + (treatment === 'reference' ? '' : '-' + treatment)
  return {
    key,
    id,
    fov,
    treatment,
    scene,
    sky: reviewSavedSky(scene.name + ' · ' + key, studyScenario(scene)),
  }
}

export function cases() {
  const result = ids.flatMap((id) => {
    const fields: Field[] = ['N4', 'M2', 'H1'].includes(id) ? [32, 72, 12] : [32]
    return fields.map((fov) => observation(id, fov))
  })
  return result.concat(
    observation('N4', 32, 'cloud'),
    observation('N4', 32, 'gap'),
    observation('H1', 32, 'urban'),
    observation('M2', 32, 'valley'),
  )
}
export type Case = ReturnType<typeof observation>
