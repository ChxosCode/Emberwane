import type { Environment } from '../simulation/visibility/environment'
import { eclipseFor, eventForActive, type EclipseState } from '../astronomy/lunarEclipse'
import { moonPhaseName } from '../astronomy/moonPhase'
import { civil, displayDate } from '../exploration/civil'
import { placeForSite } from '../exploration/places'

type Reading = [string, string]
export function lunarStage(shadow: EclipseState) {
  switch (shadow.phase) {
    case 'total':
      return 'Total lunar eclipse'
    case 'partial':
      return 'Partial lunar eclipse'
    case 'penumbral':
      return 'Penumbral lunar eclipse'
    default:
      return ''
  }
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
  if (shadow.phase === 'partial')
    return 'Partial eclipse · ' + umbralArea(shadow.coverage) + ' in umbra'
  return shadow.phase === 'total' ? 'Total eclipse' : 'Penumbral shading'
}

function remaining(ms: number) {
  const seconds = Math.max(1, Math.ceil(ms / 1000))
  return seconds < 60 ? seconds + ' s' : Math.ceil(seconds / 60) + ' min'
}

export function lunarReadings({ moon, sky, eclipse, conditions }: Environment) {
  const phase = moonPhaseName(sky.jdTt)
  const details: Reading[] = []
  if (!eclipse) {
    const old = !conditions.lunarEclipses && eclipseFor(sky, moon)
    const note = old
      ? 'This observation keeps the original moonlight. To see the eclipse, duplicate the saved observation and choose Use eclipse lighting.'
      : undefined
    details.push(['Illuminated', (moon.fraction * 100).toFixed(1) + '%'])
    if (old) details.push(['Lighting', 'Original · eclipse omitted'])
    return { subtitle: phase, details, note }
  }

  const event = eventForActive(eclipse)
  const zone = sky.exploration?.zone ?? placeForSite(sky.site).zone
  const stamp = (instant: number) => {
    // A boundary is first visible at the following displayed whole second.
    const t = civil((instant === event.peak ? Math.round : Math.ceil)(instant / 1000) * 1000, zone)
    return displayDate(t.date) + ' · ' + t.clock + ' ' + t.short
  }
  const entering = eclipse.utcMs < event.peak
  let note: string
  if (eclipse.phase === 'total' && event.u3 !== null) {
    note =
      'Earth blocks direct sunlight. Light filtered through its atmosphere gives the Moon a copper tint.'
    details.push(['Totality left', remaining(event.u3 - eclipse.utcMs)])
  } else if (eclipse.phase === 'partial') {
    note = entering
      ? 'Earth’s central shadow is spreading across the Moon.'
      : 'Sunlight is returning as the Moon leaves Earth’s central shadow.'
    details.push(['In Earth’s umbra', umbralArea(eclipse.coverage)])
  } else {
    note = 'Earth’s outer shadow gently dims the Moon. The change can be hard to see.'
    const next = entering ? (event.u1 ?? event.peak) : event.p4
    details.push([
      entering ? (event.u1 ? 'Until partiality' : 'Until peak') : 'Shading left',
      remaining(next - eclipse.utcMs),
    ])
  }
  const type = { penumbral: 'Penumbral', partial: 'Partial', total: 'Total' }[event.kind]
  details.push(['Eclipse type', type], ['Geometric phase', phase])
  if (eclipse.phase !== 'partial') details.push(['In Earth’s umbra', umbralArea(eclipse.coverage)])
  details.push(['Greatest eclipse', stamp(event.peak)])
  if (event.u2 !== null && event.u3 !== null) {
    const seconds = Math.round((event.u3 - event.u2) / 1000)
    details.push(
      ['Totality begins', stamp(event.u2)],
      ['Totality ends', stamp(event.u3)],
      ['Length of totality', Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s'],
    )
  }
  details.push(['Shading ends', stamp(event.p4)])
  return { subtitle: lunarStage(eclipse), details, note }
}
