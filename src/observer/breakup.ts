import type { FlightObserver } from '../simulation/flights/observer'
import { visibleSources } from '../simulation/flights/observer'
import type { DirectBeam } from '../simulation/flights/transmission'
import { enuToHorizontal, type Horizontal } from '../astronomy/frames'
import { previousUtc } from '../simulation/solutions/interpolation'
import type { FlightSolution } from '../simulation/solutions'
import type { FlightBranch, FlightSystem, FragmentEvent } from '../simulation/fragmentation/types'
import { significant, standalone } from './measurements'

export function lastHead(solution: FlightSolution) {
  return solution.termination === 'split' || solution.termination === 'release'
    ? previousUtc(solution.endMs)
    : solution.endMs
}
export function branchName(branch: FlightBranch, system: FlightSystem) {
  const kind = branch.kind
  const group = system.branches.filter((b) => b.kind === kind)
  const index = group.length > 1 ? ' ' + (group.indexOf(branch) + 1) : ''
  if (kind === 'parent') return 'Original body'
  if (kind === 'fragment')
    return branch.multiplicity > 1 ? `Fragments × ${branch.multiplicity}` : 'Fragment' + index
  return (kind === 'grain' ? 'Grain group' : 'Remnant') + index
}
export function releaseName(event: FragmentEvent) {
  if (event.kind === 'split') return 'Breakup'
  if (event.kind === 'dust') return 'Dust release'
  return event.releasedKg > 0 ? 'Grain release' : 'Erosion begins'
}
export function metricMass(kg: number) {
  if (kg === 0) return '0 mg'
  if (kg < 1e-9) return significant(kg * 1e12) + ' ng'
  if (kg < 1e-6) return significant(kg * 1e9) + ' µg'
  return standalone(kg * 1e6, 'mg')
}

// Do not jump to an unrelated surviving track when the remnant ends.
export function systemTarget(
  system: FlightSystem,
  target: 'remnant' | 'centroid',
  observer: FlightObserver,
  ms: number,
  k: number,
  blocked?: (d: Horizontal) => boolean,
  directBeam?: DirectBeam,
) {
  if (target === 'remnant') {
    for (const track of system.branches) {
      if (track.kind !== 'parent' && track.kind !== 'remnant') continue
      const m = track.sampleMotion(ms)
      if (m) return enuToHorizontal(observer.direction(m.position).enu)
    }
    return null
  }
  const sources = visibleSources(observer, system, ms, k, blocked, directBeam)
  const direction = { x: 0, y: 0, z: 0 }
  for (const s of sources) {
    direction.x += (s.enu.x * s.flux) / s.range
    direction.y += (s.enu.y * s.flux) / s.range
    direction.z += (s.enu.z * s.flux) / s.range
  }
  return Math.hypot(direction.x, direction.y, direction.z) > 0 ? enuToHorizontal(direction) : null
}
