import type { EntryLocation, ResolvedMeteor } from '../scenarios/meteors/types'
import { structureLabels } from '../simulation/fragmentation/settings'
import { standalone, significant } from './measurements'
import { offsetText } from './meteorSchedule'

export function meteorSummary(events: readonly ResolvedMeteor[]) {
  const replacements = events.filter((e) => e.definition.role === 'replacement').length
  const additions = events.length - replacements
  const count = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')
  return [
    count(events.length, 'meteor'),
    count(replacements, 'replacement'),
    count(additions, 'addition'),
  ].join(' · ')
}

function location({ latitudeDeg: lat, longitudeDeg: lon }: EntryLocation) {
  return (
    Math.abs(lat) +
    '° ' +
    (lat < 0 ? 'S' : 'N') +
    ' · ' +
    Math.abs(lon) +
    '° ' +
    (lon < 0 ? 'W' : 'E')
  )
}
export const meteorTime = (at: number) =>
  new Date(at).toISOString().replace('T', ' ').replace('Z', ' UTC')

// Shared by the live manager and the static file review. Only the manager
// has a computed solution. Never infer visibility from entry coordinates.
export function meteorFacts(event: ResolvedMeteor, events: readonly ResolvedMeteor[]) {
  const { definition: m, entry, original, shower } = event
  const same = events.filter((e) => e.entry.utcMs === entry.utcMs)
  const order = same.length > 1 ? same.indexOf(event) + 1 + ' of ' + same.length : ''
  const role = m.role === 'replacement' ? 'Replacement' : 'Addition'
  const source = shower.singular + ' · ' + role
  const stamp = meteorTime(entry.utcMs)
  const rule =
    m.time.kind === 'relative' ? offsetText(m.time.offsetMs) + ' from start' : 'Fixed UTC'
  const experiment = m.experiment
  const details = [
    'Original ' + shower.singular + ' · ' + meteorTime(original.utcMs),
    'Original entry · ' + location(original),
    ...(m.placement ? ['Relocated entry · ' + location(m.placement)] : []),
    'Air-relative speed · ' + significant(entry.relativeKmS, 5) + ' km/s',
    'Density · ' + experiment.densityKgM3 + ' kg/m³',
    'Heat of ablation · ' + experiment.heatMJkg + ' MJ/kg',
    'Efficiency · ' + experiment.efficiencyPercent + '%',
    'Emission · ' +
      (m.spectrum?.kind === 'material'
        ? 'Material spectrum'
        : m.spectrum
          ? 'Line spectrum'
          : 'Broadband'),
    'Appearance · ' + (m.appearance ? 'Custom optics' : 'Inherit sky'),
  ]
  return {
    label: [m.name, source, stamp, order].filter(Boolean).join(' · '),
    source,
    stamp,
    rule,
    order,
    details,
    body:
      standalone(entry.massMg, 'mg', { significantDigits: 5 }) +
      ' · ' +
      (m.breakup ? structureLabels[m.breakup.mode] : 'Intact'),
  }
}
