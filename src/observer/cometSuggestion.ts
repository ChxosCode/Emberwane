import { activityAt } from '../astronomy/comets/activity'
import { cometPosition, covers, type Apparition, type CometId } from '../astronomy/comets'
import type { ObserverSite } from '../astronomy/earth'
import type { Horizontal } from '../astronomy/frames'
import { observeAt } from '../astronomy/observation'
import { MS_PER_DAY } from '../astronomy/time'
import { terrainBlocks, type Terrain } from '../landscapes/obstruction'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import { environment, type Conditions } from '../simulation/visibility/environment'
import { cometExamples, examples } from './examples'

export interface CometAim extends Horizontal {
  id: CometId
}

export function validCometSite({ latitudeDeg, longitudeDeg, elevationM }: ObserverSite) {
  return (
    Math.abs(latitudeDeg) <= 90 &&
    Math.abs(longitudeDeg) <= 180 &&
    elevationM >= -500 &&
    elevationM <= 10000
  )
}

// A bounded search for a useful starting point, independent of the current
// clock and camera. Build a shortlist across the apparition, with extra
// dates near the observed example, then refine each contender in twilight.
export function suggestCometTime(
  comet: Apparition,
  site: ObserverSite,
  conditions: Conditions,
  terrain: Terrain | null,
) {
  if (!validCometSite(site)) return null
  const hour = MS_PER_DAY / 24
  function score(sky: ReturnType<typeof observeAt>) {
    if (conditions.sunlight && sky.sun.altitudeDeg > -6) return Infinity
    const head = cometPosition(comet, sky)
    if (!head || head.altitudeDeg < 2 || (terrain && terrainBlocks(terrain, head))) return Infinity
    const activity = activityAt(comet.id, sky.utcMs)!
    const background = environment(sky, conditions).sample(head).skyMag
    // Rank by apparent coma brightness after extinction, penalizing bright
    // backgrounds. Actual visibility depends on the local sky and weather.
    return (
      activity.magnitude +
      extinctionMag(head.altitudeDeg, conditions.extinction) +
      0.6 * Math.max(0, 21.7 - background)
    )
  }
  const example = examples[cometExamples[comet.id]].observation.epochUtcMs
  const days = new Set<number>()
  for (const offset of [0, -1, 1, -3, 3, -7, 7, -10, 10, -14, 14])
    days.add(Math.floor(example / MS_PER_DAY) + offset)
  for (let day = comet.startUtcMs; day < comet.untilUtcMs; day += 14 * MS_PER_DAY)
    days.add(Math.floor(day / MS_PER_DAY))

  const contenders = []
  for (const day of days) {
    let best = Infinity
    let instant = 0
    function consider(utc: number) {
      const sky = observeAt({ site, epochUtcMs: utc }, 0)
      const cost = score(sky)
      if (cost < best) {
        best = cost
        instant = utc
      }
      return sky.sun.altitudeDeg
    }
    if (!covers(comet, day * MS_PER_DAY)) continue
    for (let h = 0; h < 24; h++) {
      const utc = day * MS_PER_DAY + h * hour
      // McNaught's twilight window can be shorter than 15 minutes. A
      // coarse pass alone misses evenings where it sets soon after sunset.
      const sun = consider(utc)
      if (conditions.sunlight && sun > -21 && sun < 9)
        for (let step = 1; step < 6; step++) consider(utc + (step * hour) / 6)
    }
    if (instant) contenders.push({ instant, cost: best })
  }
  contenders.sort((a, b) => a.cost - b.cost)
  if (!contenders.length) return null
  let choice = contenders[0]!
  for (const { instant } of contenders.slice(0, 3)) {
    for (let offset = -5; offset <= 5; offset++) {
      const utc = instant + (offset * hour) / 12
      if (!covers(comet, utc)) continue
      const cost = score(observeAt({ site, epochUtcMs: utc }, 0))
      if (cost < choice.cost) choice = { instant: utc, cost }
    }
  }
  return choice.instant
}
