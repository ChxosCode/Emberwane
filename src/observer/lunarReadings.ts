import type { Environment } from '../simulation/visibility/environment'
import {
  eclipseAt,
  eclipseFor,
  eventForActive,
  type EclipseEvent,
  type EclipseState,
} from '../astronomy/lunarEclipse'
import { secondAfter, typeName } from '../astronomy/lunarCatalog'
import { localCircumstances, type EclipseCircumstances } from '../astronomy/lunarVisibility'
import { moonPhaseName } from '../astronomy/moonPhase'
import { civil, displayDate } from '../exploration/civil'
import { placeForSite } from '../exploration/places'

type Reading = [string, string]
const stages = {
  total: 'Totality',
  partial: 'Partiality',
  penumbral: 'Penumbral shading',
  clear: '',
}

export function lunarStage(shadow: EclipseState) {
  if (shadow.phase === 'clear') return ''
  return typeName(eventForActive(shadow)) + ' · ' + stages[shadow.phase]
}

// Never imply a total eclipse or zero visible shadow through rounding.
export function umbralArea(coverage: number) {
  if (coverage <= 0) return '0%'
  if (coverage >= 1) return '100%'
  if (coverage < 0.001) return '<0.1%'
  if (coverage > 0.999) return '>99.9%'
  return Number((100 * coverage).toFixed(1)) + '%'
}
export function lunarSummary(shadow: EclipseState) {
  if (shadow.phase === 'partial') return 'Partiality · ' + umbralArea(shadow.coverage) + ' in umbra'
  return stages[shadow.phase]
}

function remaining(ms: number) {
  const seconds = Math.max(1, Math.ceil(ms / 1000))
  return seconds < 60 ? seconds + ' s' : Math.round(seconds / 60) + ' min'
}
export function eclipseDuration(ms: number) {
  const seconds = Math.round(ms / 1000)
  return Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s'
}
type Horizon = Partial<Pick<EclipseCircumstances, 'riseUtcMs' | 'setUtcMs' | 'intervals'>>

// Prioritize the next actual limit at this site. A high-latitude eclipse
// can have two distinct intervals above the geometric horizon.
function localLimit(event: EclipseEvent, t: number, local: Horizon): Reading | undefined {
  const { riseUtcMs: rise, setUtcMs: set, intervals } = local
  const below = intervals
    ? !intervals.some((i) => i.startUtcMs <= t && t < i.endUtcMs)
    : (rise !== undefined && t < rise) || (set !== undefined && t >= set)
  if (below) {
    if (rise !== undefined && t < rise) return ['Moonrise in', remaining(rise - t)]
    return ['Moon', 'Below horizon']
  }
  const boundary = [event.u1, event.u2, event.u3, event.u4, event.p4].find(
    (x) => x !== null && x > t,
  )
  if (set !== undefined && t < set && (set <= (boundary ?? event.p4) || set - t <= 1800000))
    return ['Moonset in', remaining(set - t)]
}
let previous: EclipseState | undefined
export function eclipseCue(event: EclipseEvent, utcMs: number, local: Horizon) {
  const t = Math.floor(utcMs / 1000) * 1000
  if (t < event.p1) return { stage: 'Before shading', cue: 'Begins in ' + remaining(event.p1 - t) }
  if (t >= event.p4) return { stage: 'Eclipse over', cue: 'Shading has ended' }
  if (previous?.utcMs !== t) previous = eclipseAt(t)
  const stage = stages[previous.phase]
  const limit = localLimit(event, t, local)
  if (limit) return { stage, cue: limit[0] === 'Moon' ? 'Moon below horizon' : limit.join(' ') }
  const peak = Math.round(event.peak / 1000) * 1000
  if (t === peak) return { stage, cue: 'Greatest eclipse' }
  if (previous.phase === 'total' && event.u3 !== null)
    return { stage, cue: remaining(event.u3 - t) + ' of totality left' }
  if (previous.phase === 'partial')
    return { stage, cue: umbralArea(previous.coverage) + ' in umbra' }
  if (t < peak)
    return {
      stage,
      cue:
        event.u1 === null
          ? 'Peak in ' + remaining(peak - t)
          : 'Partiality in ' + remaining(event.u1 - t),
    }
  return { stage, cue: 'Ends in ' + remaining(event.p4 - t) }
}

export function lunarReadings({ moon, sky, eclipse, conditions }: Environment) {
  const phase = moonPhaseName(sky.jdTt)
  const details: Reading[] = []
  if (!eclipse) {
    const old = !conditions.lunarEclipses && eclipseFor(sky, moon)
    const note = old
      ? 'This observation keeps its original moonlight. Preview a temporary eclipse in Explore or duplicate the observation and choose Use eclipse lighting.'
      : undefined
    details.push(['Illuminated', (moon.fraction * 100).toFixed(1) + '%'])
    if (old) details.push(['Lighting', 'Original · eclipse omitted'])
    return { subtitle: phase, details, note }
  }
  const event = eventForActive(eclipse)
  const at = eclipse.utcMs
  const local = localCircumstances(event, sky.site)
  const zone = sky.exploration?.zone ?? placeForSite(sky.site).zone
  const stamp = (instant: number) => {
    const t = civil(
      instant === event.peak ? Math.round(instant / 1000) * 1000 : secondAfter(instant),
      zone,
    )
    return displayDate(t.date) + ' · ' + t.clock + ' ' + t.short
  }
  const entering = at < event.peak
  const limit = localLimit(event, at, local)
  if (limit) details.push(limit)
  let note: string
  if (eclipse.phase === 'total' && event.u3 !== null) {
    note =
      'Earth blocks direct sunlight. Light filtered through its atmosphere gives the Moon a copper tint.'
    if (!limit) details.push(['Totality left', remaining(event.u3 - at)])
  } else if (eclipse.phase === 'partial') {
    note = entering
      ? 'Earth’s central shadow is spreading across the Moon.'
      : 'Sunlight is returning as the Moon leaves Earth’s central shadow.'
    if (!limit && event.u2 !== null && at < event.u2)
      details.push(['Totality in', remaining(event.u2 - at)])
  } else {
    note = 'Earth’s outer shadow gently dims the Moon. The change can be hard to see.'
    if (!limit)
      details.push([
        entering ? (event.u1 ? 'Until partiality' : 'Until peak') : 'Shading left',
        remaining((entering ? (event.u1 ?? event.peak) : event.p4) - at),
      ])
  }
  if (moon.altitudeDeg < 0)
    note =
      local.riseUtcMs && at < local.riseUtcMs
        ? 'The eclipse is underway. The Moon will rise during this event.'
        : 'The eclipse continues below the horizon here.'
  else if (limit?.[0] === 'Moonset in')
    note = 'The Moon sets here before the eclipse ends. The times below describe the whole event.'
  if (phase !== 'Full moon') note += ' The Moon is near full.'
  details.push(
    ['In Earth’s umbra', umbralArea(eclipse.coverage)],
    ['Current stage', stages[eclipse.phase]],
    ['Geometric phase', phase],
  )
  if (local.riseUtcMs !== undefined) details.push(['Moonrise here', stamp(local.riseUtcMs)])
  if (local.setUtcMs !== undefined) details.push(['Moonset here', stamp(local.setUtcMs)])
  details.push(['Greatest eclipse', stamp(event.peak)], ['Shading begins', stamp(event.p1)])
  if (event.u1 !== null) details.push(['Partiality begins', stamp(event.u1)])
  if (event.u2 !== null && event.u3 !== null) {
    const duration = secondAfter(event.u3) - secondAfter(event.u2)
    details.push(
      ['Totality begins', stamp(event.u2)],
      ['Totality ends', stamp(event.u3)],
      ['Length of totality', eclipseDuration(duration)],
    )
    if (local.visibleTotalityMs < duration)
      details.push([
        'Visible totality',
        local.visibleTotalityMs ? eclipseDuration(local.visibleTotalityMs) : 'Below horizon',
      ])
  }
  if (event.u4 !== null) details.push(['Partiality ends', stamp(event.u4)])
  details.push(['Shading ends', stamp(event.p4)])
  return { subtitle: lunarStage(eclipse), details, note }
}
