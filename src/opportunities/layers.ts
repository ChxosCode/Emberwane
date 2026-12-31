import type { Candidate, DiscoveryRequest, Opportunity } from './types'

export const subjectLayers = {
  sunlight: { name: 'sunlight', warning: 'Sunlight is off in this sky.' },
  moonlight: { name: 'moonlight', warning: 'Moonlight is off in this sky.' },
  planets: { name: 'planets', warning: 'Planets are hidden.' },
  milkyWay: { name: 'the Milky Way', warning: 'The Milky Way is hidden.' },
  meteors: { name: 'meteors', warning: 'Meteor flights are off.' },
} as const
export type SubjectLayer = keyof typeof subjectLayers
type Subject = Pick<Candidate, 'family' | 'targets'> & Pick<Opportunity, 'playback'>
type Switches = Pick<DiscoveryRequest, 'layers' | 'conditions'>

/** Use the same requirements for the frozen search and the live visit.
 * The Galactic center can be seen without sunlight, but its dawn cannot play. */
export function missingLayers(
  { family, targets, playback }: Subject,
  { layers, conditions }: Switches,
) {
  const missing: SubjectLayer[] = []
  if (
    conditions?.sunlight === false &&
    (family === 'twilight' || family === 'geography' || (family === 'milky-way' && playback))
  )
    missing.push('sunlight')
  if (conditions?.moonlight === false && targets.some((target) => target.name === 'Moon'))
    missing.push('moonlight')
  if (layers?.planets === false && (family === 'planets' || family === 'moon-planet'))
    missing.push('planets')
  if (layers?.milkyWay === false && family === 'milky-way') missing.push('milkyWay')
  if (layers?.meteors === false && family === 'meteors') missing.push('meteors')
  return missing
}

export function subjectNotice(missing: readonly SubjectLayer[]) {
  if (!missing.length) return ''
  return missing.map((layer) => subjectLayers[layer].warning).join(' ')
}

export function layerNames(missing: readonly SubjectLayer[]) {
  return missing.map((layer) => subjectLayers[layer].name).join(' and ')
}
