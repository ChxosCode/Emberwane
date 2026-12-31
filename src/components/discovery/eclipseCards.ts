import { civil, displayDate } from '../../exploration/civil'
import type { Opportunity } from '../../opportunities/types'
import { aboveHorizon, instantLabel } from '../eclipse/timing'

// Curated copy belongs to these visits, never to every view of the same eclipse.
const stories: Record<string, [string, string]> = {
  '2025-03-14': ['Copper Moon over the prairie', 'A total eclipse among the stars.'],
  '2018-07-27': ['A long night in shadow', 'Over 100 minutes of totality.'],
  '2015-04-04': ['A fleeting totality', 'Less than five minutes of totality.'],
  '2026-03-03': ['An eclipse at dawn', 'The Moon sets during totality.'],
  '2026-08-28': ['A silver sliver', 'A deep partial eclipse leaves a bright rim.'],
}

function localView(item: Opportunity) {
  const { event, visibleTotalityMs } = item.eclipse!
  const t = item.utcMs
  const total = event.u2 !== null && event.u3 !== null && t >= event.u2 && t < event.u3
  const partial = event.u1 !== null && event.u4 !== null && t >= event.u1 && t < event.u4
  if (!partial) return 'Subtle shading along one edge.'
  const high = (item.metrics?.moonAltitudeDeg ?? 0) >= 45
  const dark = (item.metrics?.solarAltitudeDeg ?? 0) <= -15
  const sky =
    high && dark ? 'high in the night sky' : high ? 'high in the sky' : dark ? 'at night' : ''
  if (total) {
    if (visibleTotalityMs > 3600000)
      return dark ? 'Over an hour of totality in a dark sky.' : 'Over an hour of totality.'
    if (visibleTotalityMs < 300000) return 'A brief glimpse of totality.'
    return sky ? 'Totality ' + sky + '.' : 'See the Moon turn copper.'
  }
  const depth =
    event.kind === 'partial' && event.coverage > 0.9 && t === Math.round(event.peak / 1000) * 1000
  return sky
    ? (depth ? 'A thin bright rim ' : 'A curved shadow ') + sky + '.'
    : 'A curved shadow crosses the Moon.'
}

/** One description for the simulated view at the destination's opening.
 * The global eclipse title stays separate from what can be seen locally. */
export function eclipseCard(item: Opportunity, compareUtc?: number) {
  const e = item.eclipse!
  const comparison = compareUtc !== undefined
  const { name, zone } = item.place
  const [title, story] = item.origin === 'historical' ? (stories[e.event.id] ?? []) : []
  const local = civil(item.utcMs, zone)
  const date = displayDate(local.date)
  const time = local.clock.slice(0, 5) + '\u00a0' + local.short
  const blocked = item.visibility === 'blocked'
  const same = compareUtc === item.utcMs
  const badge = e.next
    ? e.recommended
      ? 'Next & recommended'
      : 'Next visible here'
    : e.recommended
      ? 'Recommended'
      : ''
  const description = blocked ? '' : (story ?? localView(item))
  const warning = item.warnings[0] ?? ''
  const otherTime =
    compareUtc !== undefined && !same
      ? instantLabel(compareUtc, zone) +
        (aboveHorizon(e, item.site, compareUtc) ? '' : ' · Below horizon')
      : ''
  return {
    heading: comparison ? name : (title ?? item.title),
    subtitle: comparison
      ? (same ? 'Best here · Same instant' : 'Best here') + ' · ' + instantLabel(item.utcMs, zone)
      : name + ' · ' + date + ' · ' + time,
    label: same
      ? 'Same instant in ' + name + ' · Best here · ' + date
      : ['Preview ' + item.title, name, date, title].filter(Boolean).join(' · '),
    badge,
    description,
    warning,
    blocked,
    otherTime,
  }
}
