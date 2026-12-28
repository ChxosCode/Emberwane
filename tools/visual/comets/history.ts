import { cometCatalog, type CometId } from '../../../src/astronomy/comets'
import { openingAt } from '../../../src/scenarios'
import { references, type PlateId } from './reference'
import { ids } from './geometry'
import { scenes, type Scene } from './scenes'
import type { NamedSite } from './observerForm'
import type { Study } from './study'

export const models: Record<CometId, PlateId> = { neowise: 'N4', 'hale-bopp': 'H1', mcnaught: 'M2' }
export const historyScenes: Scene[] = cometCatalog.map((history) => {
  const plate = scenes.find((s) => s.id === models[history.id])!
  return { ...plate, history, startUtcMs: history.startUtcMs, endUtcMs: history.untilUtcMs - 1 }
})

// Keep historical dates independent of the chosen observer. Named study links
// additionally supply a starting site and framing, never a second model.
export function historicOpening(id: string | null, mark: string | null): Scene {
  const plate = scenes.find((s) => s.id === mark)
  if (plate) {
    const scene = historyScenes.find((s) => s.id[0] === plate.id[0])!
    return { ...scene, site: plate.site, view: plate.view, anchorUtcMs: plate.anchorUtcMs }
  }
  return historyScenes.find((s) => s.history!.id === id) ?? historyScenes[0]!
}

export function historicalMarks(scene: Scene) {
  if (!scene.history) return []
  const marks = ids
    .filter((id) => id[0] === scene.id[0])
    .map((id) => ({ label: String(id), utcMs: Date.parse(references[id].utc) }))
  return [
    ...marks,
    { label: 'Perihelion', utcMs: scene.history.perihelionUtcMs },
    { label: 'Closest to Earth', utcMs: scene.history.closestUtcMs },
  ].sort((a, b) => a.utcMs - b.utcMs)
}

export async function relocate(study: Study, site: NamedSite) {
  if (!study.scene.history || !study.ready || study.clouds.pending) return
  const utcMs = study.utcMs
  const relocation = {
    utcMs,
    opening: openingAt(utcMs, study.view, study.rate),
    landscapeId: study.landscape,
    conditions: { ...study.conditions() },
    clouds: study.clouds.saved ?? undefined,
  }
  await study.openShot({ ...study.scene, site, relocation })
}
