import type { StarReading } from '../simulation/perception'
import type { TrainSample } from '../simulation/trains'
import { magnitude, significant, standalone } from './measurements'
import type { ReadingSection } from './readingSummary'
import type { RecoverySlot } from './useRecovery'

/** Compare the unrounded source channels, independent of atmospheric loss and display gain. */
export function dominantLight(afterglow: number, persistent: number) {
  if (!Number.isFinite(afterglow) || !Number.isFinite(persistent))
    return 'Source light is unavailable.'
  if (afterglow === 0 && persistent === 0) return 'The train emits no light at this instant.'
  if (afterglow === persistent) return 'Afterglow and persistent light are equal at the source.'
  return afterglow > persistent
    ? 'Afterglow dominates at the source.'
    : 'Persistent light dominates at the source.'
}

type Target = Pick<StarReading, 'blocked' | 'inField' | 'marginMag'>

/** A nonnegative margin only establishes a modeled threshold, not an actual sighting. */
export function starMargin(target: Target | null, name = 'The target star') {
  if (!target) return 'The target star reading is unavailable.'
  if (target.blocked) return name + ' is obscured.'
  if (!target.inField) return name + ' is outside the gaze field.'
  if (!Number.isFinite(target.marginMag)) return 'The visibility margin is unavailable.'
  const relation = target.marginMag > 0 ? 'above' : target.marginMag < 0 ? 'below' : 'at'
  return name + ' is ' + relation + ' the modeled visibility threshold.'
}

// Very faint packets are skipped before projection. A missing centroid alone
// cannot distinguish dim light from a blocked line of sight.
export function trainLightStatus(sample: Pick<TrainSample, 'intrinsic' | 'flux'> | null) {
  if (!sample) return 'Train readings are unavailable.'
  if (sample.intrinsic === 0) return 'The train emits no light at this instant.'
  if (sample.flux === 0) return 'No modeled light reaches the site at this instant.'
  return ''
}

type Channels = Pick<TrainSample, 'afterglow' | 'persistent'>
type TrainReading = Channels &
  Pick<TrainSample, 'intrinsic' | 'flux' | 'centroid' | 'displacementM'>

export function trainSnapshot(
  sample: TrainReading | null,
  source: Channels | undefined,
  partial: boolean,
): ReadingSection {
  const title = 'Train · relative light'
  if (!sample || !source) return { title, summary: 'Train readings are unavailable.', rows: [] }
  const light = trainLightStatus(sample) || dominantLight(source.afterglow, source.persistent)
  return {
    title,
    summary: partial ? 'Partial flight. ' + light : light,
    rows: [
      ['Source · afterglow', significant(source.afterglow)],
      ['Source · persistent', significant(source.persistent)],
      ['Received · afterglow', significant(sample.afterglow)],
      ['Received · persistent', significant(sample.persistent)],
      ['Mean drift', sample.centroid ? standalone(sample.displacementM, 'm', 0) : 'Unavailable'],
    ],
  }
}

type TargetReading = Target &
  Pick<StarReading, 'hip' | 'magnitude' | 'baselineLimitMag' | 'contrastLimitMag'>

export function recoverySnapshot(
  slot: RecoverySlot,
  target: TargetReading | null,
  deficitMag: number | undefined,
  status: string,
): ReadingSection {
  const title = 'Recovery · Observer ' + slot
  if (deficitMag === undefined || !Number.isFinite(deficitMag))
    return { title, summary: status || 'Recovery readings are unavailable.', rows: [] }
  const loss = significant(deficitMag) + ' mag'
  // History can survive an edit to the same observer. It cannot certify a
  // margin for a target or gaze that is still being updated.
  if (status) return { title, summary: status, rows: [['Previous sensitivity loss', loss]] }
  const rows: [string, string][] = []
  if (target && !target.blocked) {
    const margin = (value: number) =>
      Number.isFinite(value) ? magnitude(value, 3) + ' mag' : 'Unavailable'
    rows.push(
      ['Effective margin', margin(target.marginMag)],
      ['Contrast-only margin', margin(target.contrastLimitMag - target.magnitude)],
      ['Baseline margin', margin(target.baselineLimitMag - target.magnitude)],
    )
  }
  rows.push(['Sensitivity loss', loss])
  const name = target?.hip ? 'HIP ' + target.hip : 'The custom star'
  return { title, summary: starMargin(target, name), rows }
}
