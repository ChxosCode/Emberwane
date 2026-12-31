import { civil, displayDate } from '../../../src/exploration/civil'
import { streamForWindow } from '../../../src/exploration/seasons'
import { ENTRY_SEED } from '../../../src/observer/entries'
import { newObservation } from '../../../src/observer/examples'
import { captureObservation } from '../../../src/observer/scenarioCapture'
import type { View } from '../../../src/observer/view'
import type { OpportunityOpening } from '../../../src/opportunities/types'
import type { CloudConfig } from '../../../src/simulation/clouds/config'
import type { Conditions } from '../../../src/simulation/visibility/environment'

export interface LocalSky {
  epochUtcMs: number
  conditions: Conditions
  clouds?: CloudConfig
}

// Keep the weather clock used in scoring. Changing the epoch at the jump
// would show a different patch of cloud over the same target.
export function reviewScenario(
  item: Pick<OpportunityOpening, 'site' | 'place' | 'utcMs' | 'landscapeId' | 'origin'>,
  local: LocalSky,
  view: View,
) {
  const { site, place, utcMs, landscapeId } = item
  const here = item.origin === 'local'
  const observation = {
    site,
    exploration: { ...place, activity: 'seasonal' as const },
    epochUtcMs: here ? local.epochUtcMs : Math.floor(utcMs),
  }
  const sky = newObservation({ observation, shower: streamForWindow(utcMs), seed: ENTRY_SEED })
  const result = captureObservation(
    {
      ...sky,
      observation,
      utcMs,
      landscapeId,
      view,
      conditions: here ? local.conditions : sky.conditions,
    },
    sky,
    {
      spectral: sky.spectral,
      optics: sky.optics,
      appearance: 'natural',
      planets: true,
      milkyWay: true,
      twinkling: false,
      grassMotion: false,
    },
    undefined,
    undefined,
    undefined,
    here ? local.clouds : undefined,
  )
  if (!result.ok) throw Error(result.message)
  return result.scenario
}

export function stamp(utcMs: number, zone: string, seconds = false) {
  const t = civil(utcMs, zone)
  return displayDate(t.date) + ' · ' + (seconds ? t.clock : t.clock.slice(0, 5)) + ' ' + t.short
}

/** Include the date across midnight and the zone across a repeated hour. */
export function openingLabel({
  utcMs,
  startUtcMs,
  endUtcMs,
  place: { zone },
}: Pick<OpportunityOpening, 'utcMs' | 'startUtcMs' | 'endUtcMs' | 'place'>) {
  const at = civil(utcMs, zone)
  if (civil(startUtcMs, zone).date !== civil(endUtcMs, zone).date) return stamp(utcMs, zone)
  return at.clock.slice(0, 5) + ' ' + at.short
}

export function interval(start: number, end: number, zone: string) {
  const from = civil(start, zone)
  const to = civil(end, zone)
  if (from.date !== to.date || from.offsetMs !== to.offsetMs)
    return stamp(start, zone) + ' – ' + stamp(end, zone)
  return (
    displayDate(from.date) +
    ' · ' +
    from.clock.slice(0, 5) +
    '–' +
    to.clock.slice(0, 5) +
    ' ' +
    to.short
  )
}
