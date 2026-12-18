import type { FlightSample, Model } from '../simulation/solutions'
import type { FlightVisibility } from './flightVisibility'
import { decimal, magnitude, standalone } from './measurements'
import { modelLabels } from './plot'
import type { ReadingSection } from './readingSummary'
import type { FlightInspection } from './useFlightInspection'

/** A pending comparison should not displace the selected, valid model. */
export function flightModelState(
  ui: Pick<
    FlightInspection,
    'current' | 'active' | 'activeError' | 'thermalPreview' | 'empiricalDark' | 'pending'
  >,
) {
  const model = ui.current
  const previous = model === 'thermal' ? ui.thermalPreview : ''
  if (ui.active && !previous) return ''
  if (model === 'empirical' && ui.empiricalDark)
    return 'The Empirical model predicts a dark flight.'
  const state = ui.activeError
    ? 'calculation failed'
    : model !== 'empirical' && ui.pending.includes(model)
      ? 'calculation in progress'
      : 'result unavailable'
  return modelLabels[model] + ' ' + state + '.' + (previous ? ' ' + previous + '.' : '')
}

// Interpret the inspector's phase at this instant, independent of zoom,
// displayed gain and the resolution of the plotted curve.
const phaseText = {
  Dark: 'The model predicts no emitted light.',
  'Before release': 'The selected component has not yet separated.',
  Complete: 'The flight is complete.',
  Wake: 'The flight has ended. Its wake remains in the display.',
  Exposure: 'The flight has ended. Its light remains in the shutter exposure.',
  Ended: 'The selected flight or component has ended.',
  Occluded: 'The horizon or terrain blocks this view of the meteor.',
  'Pre-luminous': 'The meteor has not started emitting light.',
  Onset: 'The meteor is beginning to emit light.',
  Extinction: 'The modeled light has ended.',
  'Emission peak': 'Emitted optical power is at its peak.',
  Transferred: 'The selected body has transferred its remaining mass.',
  Terminal: 'The flight has reached its final point.',
  Heating: 'The body is heating before evaporation.',
  'In flight': 'This flight includes a breakup or release of material.',
  Brightening: 'The cursor is before the emission peak.',
  Fading: 'The cursor is past the emission peak.',
}

interface Cursor {
  model: Model
  state: string
  scope: string
  phase:
    keyof typeof phaseText | 'Calculation failed' | 'Calculating' | 'Unavailable' | 'Last result'
  elapsedMs: number
  sample: Pick<
    FlightSample,
    'heightKm' | 'speedKmS' | 'opticalW' | 'components' | 'extrapolated'
  > | null
  receivedMag: number | null
  visibility: FlightVisibility | null
}

function detectionSummary(v: FlightVisibility) {
  if (v.reference === 'Outside field')
    return 'The luminous path is outside the fixed reference field.'
  if (v.summary === 'Watching best path')
    return v.reference === 'Seen'
      ? 'The simulated observer detected this meteor in the fixed reference field.'
      : 'The simulated observer missed this meteor in the fixed reference field.'
  return v.description
}

export function flightSnapshot({
  model,
  state,
  scope,
  phase,
  elapsedMs,
  sample,
  receivedMag,
  visibility,
}: Cursor): readonly ReadingSection[] {
  const rows: [string, string][] = [
    ['Phase', phase],
    ['Time since entry', (elapsedMs / 1000).toFixed(3) + ' s'],
  ]
  const current =
    phase !== 'Calculation failed' &&
    phase !== 'Calculating' &&
    phase !== 'Unavailable' &&
    phase !== 'Last result'
  const sections: ReadingSection[] = [
    {
      title: 'At the cursor · ' + modelLabels[model] + ' · ' + scope,
      summary: state || (current ? phaseText[phase] : phase),
      rows,
    },
  ]
  if (!current && phase !== 'Last result') return sections
  if (sample) {
    const received =
      receivedMag !== null && Number.isFinite(receivedMag)
        ? magnitude(receivedMag) + ' mag'
        : sample.opticalW === 0
          ? 'No light'
          : phase === 'Occluded'
            ? 'Obscured'
            : 'Unavailable'
    rows.push(
      [sample.components ? 'Lead height' : 'Height', decimal(sample.heightKm, 2, true) + ' km'],
      [
        sample.components ? 'Lead air-relative speed' : 'Air-relative speed',
        decimal(sample.speedKmS, 3, true) + ' km/s',
      ],
      ['Emitted optical power', standalone(sample.opticalW, 'W', 0)],
      ['Received magnitude', received],
    )
    if (sample.extrapolated) rows.push(['Calibration', 'CAMO extrapolated'])
  }
  // Component selection changes only the cursor readings. The probabilities
  // and simulated outcome always come from the root flight assessment.
  if (visibility)
    sections.push({
      title:
        phase === 'Last result'
          ? 'Whole-flight visibility · Last Thermal result'
          : 'Whole-flight visibility',
      summary: detectionSummary(visibility),
      rows: [
        ['Reference field chance', visibility.fieldChance],
        ['Simulated outcome', visibility.reference],
        ['Watching best path', visibility.chance],
      ],
    })
  return sections
}
