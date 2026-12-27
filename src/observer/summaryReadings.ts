import type { StarReading } from '../simulation/perception'
import type { FlightSample } from '../simulation/solutions'
import type { TrainSample } from '../simulation/trains'
import { decimal, magnitude, significant, standalone } from './measurements'

// The order is part of the presentation only. No model or chart is selected by a change here.
const defaults = {
  flight: ['power', 'mag', 'height'],
  train: ['rec', 'src', 'drift'],
  recovery: ['margin', 'loss'],
} as const

export const summaryMetrics = {
  flight: {
    power: ['Emitted power', 'Emitted', 'Light emitted at the cursor'],
    mag: ['Received magnitude', 'Received', 'At the observation site'],
    height: ['Altitude', 'Altitude', 'Height above the Earth'],
    speed: ['Air-relative speed', 'Speed', 'Through the surrounding air'],
    sodium: ['Na · relative', 'Na · rel.', 'Sodium line strength · Thermal material model'],
    brightness: ['Added light', 'Added light', 'Whole meteor on the reference surface · Thermal'],
  },
  train: {
    rec: ['Received light', 'Site · rel.', 'At the observer · relative'],
    src: ['Source light', 'Source · rel.', 'Before atmospheric loss · relative'],
    drift: ['Mean drift', 'Mean drift', 'Light-weighted displacement'],
    len: ['Length', 'Length', 'Luminous extent'],
    width: ['Width σ', 'Width σ', 'Spread of the glowing gas'],
    deposit: ['Deposited mass', 'Deposited', 'Vapor · whole flight'],
  },
  recovery: {
    margin: ['Star margin', 'Star margin', 'Relative to the modeled visibility threshold'],
    loss: ['Sensitivity loss', 'Loss', 'Current sensitivity deficit'],
    exposure: ['Exposure', 'Exposure', 'Integrated flash at gaze'],
    cross: ['First return', 'First return', 'First threshold crossing after flight end'],
  },
} as const

export type SummaryWorkspace = keyof typeof defaults
type Metrics = typeof summaryMetrics
type FlightKey = keyof Metrics['flight']
type TrainKey = keyof Metrics['train']
type RecoveryKey = keyof Metrics['recovery']
export type SummaryKey = FlightKey | TrainKey | RecoveryKey
export type SummarySelection = {
  readonly workspace: SummaryWorkspace
  cells: readonly SummaryKey[]
}

export function summarySelection(workspace: SummaryWorkspace): SummarySelection {
  return { workspace, cells: [...defaults[workspace]] }
}

export function chooseReading(state: SummarySelection, index: number, key: SummaryKey) {
  const next = [...state.cells]
  const old = next[index]
  if (!old || old === key || !Object.hasOwn(summaryMetrics[state.workspace], key)) return
  const other = next.indexOf(key)
  if (other >= 0) next[other] = old
  next[index] = key
  state.cells = next
}

export function restoreReadings(state: SummarySelection) {
  state.cells = [...defaults[state.workspace]]
}

export const readingLabels = {
  ...summaryMetrics.flight,
  ...summaryMetrics.train,
  ...summaryMetrics.recovery,
}

const absent = '—'

export function flightValue(
  key: FlightKey,
  sample: Pick<FlightSample, 'opticalW' | 'heightKm' | 'speedKmS'> | null | undefined,
  receivedMag: number | null | undefined,
  sodium: () => number | undefined,
  addedLux: () => number | undefined,
) {
  // These two diagnostics are optional and can be expensive. Resolve them
  // only for a selected reading or its open picker.
  if (key === 'brightness') {
    const value = addedLux()
    return value === undefined ? absent : significant(value * 1e6) + ' µlx'
  }
  if (!sample) return absent
  switch (key) {
    case 'power':
      return standalone(sample.opticalW, 'W', 0)
    case 'mag':
      return receivedMag == null
        ? absent
        : Number.isFinite(receivedMag)
          ? magnitude(receivedMag) + ' mag'
          : sample.opticalW === 0
            ? 'No light'
            : 'Obscured'
    case 'height':
      return decimal(sample.heightKm, 1, true) + ' km'
    case 'speed':
      return decimal(sample.speedKmS, 2, true) + ' km/s'
    case 'sodium':
      return significant(sodium())
  }
}

type TrainCursor = Pick<
  TrainSample,
  'flux' | 'intrinsic' | 'displacementM' | 'lengthKm' | 'sigmaM' | 'centroid'
>
export function trainValue(
  key: TrainKey,
  sample: TrainCursor | null,
  depositedMg: () => number | undefined,
) {
  if (key === 'deposit') return standalone(depositedMg(), 'mg', { significantDigits: 4 })
  if (!sample) return absent
  if (key === 'rec') return significant(sample.flux)
  if (key === 'src') return significant(sample.intrinsic)
  if (!sample.centroid) return absent
  switch (key) {
    case 'drift':
      return standalone(sample.displacementM, 'm', 0)
    case 'len':
      return decimal(sample.lengthKm, 2, true) + ' km'
    case 'width':
      return decimal(sample.sigmaM, 1, true) + ' m'
  }
}

type Target = Pick<StarReading, 'blocked' | 'inField' | 'marginMag'>
export function targetStatus(target: Target | null | undefined) {
  if (!target) return 'Unavailable'
  if (target.blocked) return 'Obscured'
  if (!target.inField) return 'Outside field'
  if (!Number.isFinite(target.marginMag)) return 'Unavailable'
  return target.marginMag < 0 ? 'Below threshold' : 'Meets threshold'
}

export function recoveryValue(
  key: RecoveryKey,
  target: Target | null | undefined,
  state: { deficitMag: number; exposureLuxS: number } | null,
  firstReturn: () => string,
) {
  if (!state) return absent
  switch (key) {
    case 'margin':
      if (!target || target.blocked || !Number.isFinite(target.marginMag)) return absent
      return magnitude(target.marginMag, 3) + ' mag'
    case 'loss':
      return decimal(state.deficitMag, 3, true) + ' mag'
    case 'exposure':
      return standalone(state.exposureLuxS * 1e6, 'µlx·s', { significantDigits: 4 })
    case 'cross':
      return firstReturn()
  }
}
