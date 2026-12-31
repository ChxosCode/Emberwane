import { activityAt } from '../astronomy/comets/activity'
import { cometPosition, covers, type Apparition, type CometId } from '../astronomy/comets'
import { assessComet, type CometVisibility } from '../astronomy/comets/visibility'
import type { ObserverSite } from '../astronomy/earth'
import type { Horizontal } from '../astronomy/frames'
import { observeAt } from '../astronomy/observation'
import { MS_PER_DAY } from '../astronomy/time'
import { terrainBlocks, type Terrain } from '../landscapes/obstruction'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import {
  defaultConditions,
  environment,
  type ObservingConditions,
} from '../simulation/visibility/environment'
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

export interface CometWindow {
  instant: number
  contrast: CometVisibility['contrast']
  shortWindow: boolean
}

const minute = 60_000
const lookAheadMinutes = 20
const coarseStepMinutes = 10
const startsToCheck = lookAheadMinutes + coarseStepMinutes
type Candidate = { instant: number; cost: number; head: Horizontal }
type WindowStart = Candidate & { adjusted: number; shortWindow: boolean }

// Cover the full apparition sparsely and every night near the three
// landmarks. A UTC day may contain both a morning and an evening pass.
function sampledDays(comet: Apparition) {
  const days = new Set<number>()
  for (let day = comet.startUtcMs; day < comet.untilUtcMs; day += 14 * MS_PER_DAY) days.add(day)
  days.add(comet.untilUtcMs - MS_PER_DAY)
  const example = examples[cometExamples[comet.id]].observation.epochUtcMs
  for (const at of [example, comet.perihelionUtcMs, comet.closestUtcMs]) {
    const first = Math.floor(at / MS_PER_DAY)
    for (let i = -5; i <= 5; i++) {
      const day = (first + i) * MS_PER_DAY
      if (covers(comet, day)) days.add(day)
    }
  }
  return days
}

// Check both the best instant and an earlier start. The brightest moment
// can come just before the head sets or the background gets too bright.
function refine(start: Candidate, at: (instant: number) => Candidate | null) {
  let center = start
  for (let offset = coarseStepMinutes - 60; offset < 60; offset += coarseStepMinutes) {
    const next = at(start.instant + offset * minute)
    if (next && next.cost < center.cost) center = next
  }
  // One-minute starts from 20 min before to 9 min after the coarse peak.
  // Look ahead up to 20 min for uninterrupted, comparable light.
  const samples = Array.from({ length: startsToCheck + lookAheadMinutes }, (_, i) =>
    at(center.instant + (i - lookAheadMinutes) * minute),
  )
  let peak: WindowStart | undefined, preferred: WindowStart | undefined
  for (let i = 0; i < startsToCheck; i++) {
    const point = samples[i]
    if (!point) continue
    let minutes = 0
    while (minutes < lookAheadMinutes) {
      const next = samples[i + minutes + 1]
      if (!next || next.cost > point.cost + 0.75) break
      minutes++
    }
    // A longer opportunity can offset up to 0.4 mag in the ranking.
    // Neither this adjustment nor the sky penalty changes reported light.
    const adjusted = point.cost + 0.4 * (1 - minutes / lookAheadMinutes)
    const result = { ...point, adjusted, shortWindow: minutes < 10 }
    if (!peak || result.cost < peak.cost) peak = result
    if (!preferred || result.adjusted < preferred.adjusted) preferred = result
  }
  if (!peak || !preferred) return []
  return peak === preferred ? [peak] : [peak, preferred]
}

/** A suggested start, independent of camera, playback, clouds and aurora.
 * Narrow twilight windows can disappear between coarse samples. Check the
 * very first and last dark-enough minutes before shortlisting any nights. */
export function suggestCometWindow(
  comet: Apparition,
  site: ObserverSite,
  settings: ObservingConditions,
  terrain: Terrain | null,
): CometWindow | null {
  if (!validCometSite(site)) return null
  const { skyMag, extinction, sunlight, moonlight } = settings
  const conditions = {
    ...defaultConditions,
    skyMag,
    extinction,
    sunlight,
    moonlight,
    ...(settings.lunarEclipses && { lunarEclipses: settings.lunarEclipses }),
  }

  function candidate(sky: ReturnType<typeof observeAt>): Candidate | null {
    if (conditions.sunlight && sky.sun.altitudeDeg > -6) return null
    const head = cometPosition(comet, sky)
    if (!head || head.altitudeDeg < 2 || (terrain && terrainBlocks(terrain, head))) return null
    const activity = activityAt(comet.id, sky.utcMs)!
    const background = environment(sky, conditions).sample(head).skyMag
    const cost =
      activity.magnitude +
      extinctionMag(head.altitudeDeg, conditions.extinction) +
      0.6 * Math.max(0, 21.7 - background)
    return { instant: sky.utcMs, cost, head }
  }

  const contenders: Candidate[] = []
  for (const day of sampledDays(comet)) {
    let best: Candidate | null = null
    function consider(offset: number) {
      const sky = observeAt({ site, epochUtcMs: day + offset * minute }, 0)
      const next = offset < 1440 ? candidate(sky) : null
      if (next && (!best || next.cost < best.cost)) best = next
      return sky.sun.altitudeDeg <= -6
    }
    let dark = consider(0)
    for (let end = 60; end <= 1440; end += 60) {
      const after = consider(end)
      if (conditions.sunlight && dark !== after) {
        let lo = end - 60,
          hi = end
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2)
          if (consider(mid) === dark) lo = mid
          else hi = mid
        }
      }
      dark = after
    }
    if (best) contenders.push(best)
  }

  function at(instant: number) {
    return covers(comet, instant) ? candidate(observeAt({ site, epochUtcMs: instant }, 0)) : null
  }
  contenders.sort((a, b) => a.cost - b.cost)
  const finalists = contenders.slice(0, 6).flatMap((start) => refine(start, at))
  const rank = { prominent: 0, faint: 1, difficult: 2, obscured: 3 }
  let score = Infinity
  let choice: CometWindow | null = null
  for (const { instant, head, adjusted, shortWindow } of finalists) {
    const reading = assessComet({
      id: comet.id,
      site,
      skyUtcMs: instant,
      appearanceUtcMs: instant,
      conditions,
      terrain,
      probe: head,
    })
    if (!reading || reading.contrast === 'obscured' || reading.head.obstruction !== 'none') continue
    if (
      !choice ||
      rank[reading.contrast] < rank[choice.contrast] ||
      (choice.contrast === reading.contrast && adjusted < score)
    ) {
      score = adjusted
      choice = { instant, contrast: reading.contrast, shortWindow }
    }
  }
  return choice
}
