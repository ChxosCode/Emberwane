import type { FlightInspection } from './useFlightInspection'
import { modelLabels } from './plot'
import { branchName } from './breakup'
import { thermalLabel } from './useSolutions'

type Context = Pick<
  FlightInspection,
  'current' | 'skyModel' | 'active' | 'selectedBranch' | 'thermalPreview' | 'appliedThermal'
> &
  Partial<Pick<FlightInspection, 'applied' | 'appliedMatch'>>

/** Always identify the solution supplying the numbers, even when another is requested. */
export function flightSource(ui: Context) {
  if (!ui.active) return 'No current solution'
  if (ui.applied)
    return ui.current === 'experiment'
      ? ui.appliedMatch
        ? 'Applied meteor · Thermal trial'
        : 'Private preview · Thermal trial'
      : modelLabels[ui.current] + ' · Comparison'
  if (ui.current === 'experiment') return 'Modified flight · Thermal trial'
  if (ui.current === 'thermal') {
    if (ui.thermalPreview) return ui.thermalPreview
    if (ui.appliedThermal?.camo || ui.appliedThermal?.shell) {
      return 'Thermal comparison · ' + thermalLabel(ui.appliedThermal)
    }
  }
  return modelLabels[ui.current] + (ui.current === ui.skyModel ? ' · Sky model' : ' · Comparison')
}

export function flightSubject(ui: Pick<Context, 'active' | 'selectedBranch'>) {
  return ui.selectedBranch && ui.active?.system
    ? branchName(ui.selectedBranch, ui.active.system)
    : 'Entire event'
}

export const magnitudeGuide = [
  ['Absolute magnitude', 'Brightness at a standard distance of 100 km, before atmospheric loss.'],
  [
    'Geometric magnitude',
    'Brightness at the distance from the meteor to your site, before atmospheric loss.',
  ],
  [
    'Received magnitude',
    'Brightness reaching your site after atmospheric loss. Smaller or more negative magnitudes mean brighter light.',
  ],
] as const
