import type { FlightObserver } from '../simulation/flights/observer'
import type { FlightSolution, Model } from '../simulation/solutions'
import type { Environment } from '../simulation/visibility/environment'
import type { Terrain } from './terrain'
import {
  elementColors,
  elementDashes,
  elementLabel,
  elementMetrics,
  elementValues,
  graphMetals,
  showValue,
  type ElementGraph,
  type Metal,
} from './elementPlot'
import { flashMetrics, type FlashGraph } from './flashPlot'
import {
  formatMetric,
  metricValue,
  metrics,
  modelColors,
  modelDashes,
  modelLabels,
  type Metric,
} from './plot'
import { eyeMetrics, eyeValue, signed, type EyeMetric } from './recoveryPlot'
import { starMargin } from './studyInterpretation'

export interface ChartReading {
  name: string
  label: string
  color: string
  dash: string
}

interface FlightReading extends ChartReading {
  model: Model | Metal | 'total'
  value: number | null
}

interface FlightSeries {
  active: Model
  componentLabel: string
  total: FlightSolution | null
  visible: readonly FlightSolution[]
  flash: FlashGraph | null
  elements: ElementGraph | null
  hidden: ReadonlySet<Metal>
  metric: Metric
  observer: FlightObserver
  optics: Environment
  terrain: Terrain
}

function absent(solution: FlightSolution, utcMs: number) {
  if (utcMs < solution.onsetMs) return solution.branchId ? 'Before release' : 'Not started'
  return utcMs >= solution.endMs ? 'Ended' : 'Unavailable'
}

// Keep the plotted traces and pointer preview in their established order.
// On a short screen the active reading should be the first row reached.
export function selectedFirst(rows: readonly FlightReading[], active: Model) {
  const index = rows.findIndex((row) => row.model === active)
  if (index <= 0) return rows
  return [rows[index]!, ...rows.slice(0, index), ...rows.slice(index + 1)]
}

/** Interpret the displayed samples only. A single instant cannot establish a
 * trend, a peak, or whether the observer detected the meteor. */
export function flightInterpretation(
  rows: readonly FlightReading[],
  metric: Metric,
  {
    active,
    componentLabel,
    elements,
    flash,
  }: Pick<FlightSeries, 'active' | 'componentLabel' | 'elements' | 'flash'>,
): string {
  const selected = elements
    ? (rows.find((row) => row.value !== null) ?? rows[0])
    : rows.find((row) => row.model === active)
  if (!selected) return modelLabels[active] + ' has no reading at this instant.'
  if (selected.value === null) {
    switch (selected.label) {
      case 'Not started':
        return 'This flight has not started at the cursor.'
      case 'Before release':
        return 'The selected component has not been released yet.'
      case 'Ended':
        return componentLabel
          ? 'The selected component has ended.'
          : modelLabels[active] + ' has ended.'
      case 'Obscured':
        return 'The meteor emits light, but the view is obstructed.'
      case 'No light':
        return 'There is no emitted light at this instant.'
      case 'No Mg signal':
        return 'The ratio needs a measurable magnesium signal.'
      case 'No probe':
        return 'Select a sky probe for this reading.'
      case 'Blocked by terrain':
        return 'The landscape blocks the sky probe.'
      case 'Outside flight':
        return 'The cursor is outside the physical flight.'
      default:
        return 'This quantity is unavailable at the cursor.'
    }
  }
  if (flash)
    return flash.surface
      ? 'Illumination is measured on the reference surface for the whole event.'
      : 'This reading includes the whole event, independent of display gain.'
  if (elements) {
    const valid = rows.filter((row) => row.value !== null)
    if (valid.length === 1)
      return 'Only ' + selected.name + ' has a value among the displayed curves.'
    const largest = valid.reduce((a, b) => (a.value! > b.value! ? a : b))
    if (valid.some((row) => row !== largest && row.label === largest.label))
      return 'The highest readings match at the displayed precision.'
    return largest.name + ' has the highest value among the displayed curves.'
  }
  if (componentLabel) return 'The selected reading is for ' + componentLabel + '.'
  const other = rows.find((row) => row !== selected && row.model !== 'total' && row.value !== null)
  if (other && other.value !== null) {
    const cases = selected.name + ' and ' + other.name
    if (selected.value === other.value) return cases + ' have equal values at this instant.'
    if (selected.label === other.label) return cases + ' match at the displayed precision.'
    const higher = selected.value > other.value
    if (metric === 'power')
      return (
        selected.name +
        ' emits ' +
        (higher ? 'more' : 'less') +
        ' optical power than ' +
        other.name +
        ' at this instant.'
      )
    if (metric === 'absolute' || metric === 'received')
      return (
        selected.name +
        ' is ' +
        (higher ? 'fainter' : 'brighter') +
        ' than ' +
        other.name +
        ' at this instant.'
      )
    return (
      metrics[metric][1] +
      ' is ' +
      (higher ? 'higher' : 'lower') +
      ' in ' +
      selected.name +
      ' than in ' +
      other.name +
      '.'
    )
  }
  if (metric === 'power')
    return selected.value === 0
      ? 'The meteor emits no optical power at this instant.'
      : selected.name + ' predicts light emission at this instant.'
  if (metric === 'absolute') return 'This brightness is standardized to a distance of 100 km.'
  if (metric === 'received') return 'This brightness accounts for distance and atmospheric loss.'
  return metrics[metric][1] + ' is shown for ' + selected.name + ' at this instant.'
}

/** Cursor dots, information for the time slider and the pointer preview
 * share one sampler. Whole-event light remains independent of component selection. */
export function flightReadings(context: FlightSeries, utcMs: number): FlightReading[] {
  const {
    active,
    componentLabel,
    total,
    visible,
    flash,
    elements,
    hidden,
    metric,
    observer,
    optics,
    terrain,
  } = context
  if (flash) {
    const value = flash.value(utcMs)
    return [
      {
        name: modelLabels[active],
        model: active,
        color: modelColors[active],
        dash: modelDashes[active],
        value,
        label: flash.masked
          ? flash.probe
            ? 'Blocked by terrain'
            : 'No probe'
          : value === null
            ? 'Outside flight'
            : showValue(value) + ' ' + flashMetrics[flash.metric][1],
      },
    ]
  }
  if (elements) {
    const values = elementValues(elements, utcMs)
    const unit = elements.metric === 'ratios' ? '' : ' ' + elementMetrics[elements.metric][1]
    return graphMetals(elements.metric)
      .filter((metal) => !hidden.has(metal))
      .map((model) => {
        const value = values?.[model] ?? null
        return {
          name: elementLabel(model, elements.metric),
          model,
          color: elementColors[model],
          dash: elementDashes[model],
          value,
          label:
            value !== null
              ? showValue(value) + unit
              : !values
                ? absent(elements.solution, utcMs)
                : elements.metric === 'ratios'
                  ? 'No Mg signal'
                  : 'Unavailable',
        }
      })
  }
  const rows = total ? [...visible, total] : visible
  return rows.map((solution) => {
    const sample = solution.sample(utcMs)
    const model = solution === total ? 'total' : solution.model
    return {
      model,
      name:
        model === 'total'
          ? 'Event total'
          : modelLabels[model] + (model === active && componentLabel ? ' · ' + componentLabel : ''),
      color: model === 'total' ? '#d5dce7' : modelColors[model],
      dash: model === 'total' ? '3 3' : modelDashes[model],
      value:
        sample &&
        metricValue(
          metric,
          sample,
          observer,
          optics.conditions.extinction,
          terrain,
          optics.clouds && { optics: optics.clouds.optics, utcMs },
        ),
      label: sample
        ? formatMetric(metric, sample, observer, optics, terrain, 'comparison', utcMs)
        : absent(solution, utcMs),
    }
  })
}

export const recoveryColors = ['#85ebd8', '#ffb568', '#93afff'] as const
export const recoveryDashes = ['none', '6 3', '2 3'] as const
export function recoveryReadings(metric: EyeMetric, values: readonly number[]): ChartReading[] {
  const [, unit, ...names] = eyeMetrics[metric]
  return names.map((name, i) => {
    const v = values[i]
    return {
      name,
      label:
        v === undefined
          ? 'Blocked'
          : (metric === 'margin' || metric === 'limit' ? signed(v) : eyeValue(v, 4)) + ' ' + unit,
      color: recoveryColors[i]!,
      dash: recoveryDashes[i]!,
    }
  })
}

export function recoveryInterpretation(
  metric: EyeMetric,
  values: readonly number[],
  inField: boolean,
) {
  const [first, second, third] = values
  if (metric === 'margin')
    return starMargin({ blocked: first === undefined, inField, marginMag: first ?? 0 })
  if (first === undefined || second === undefined) return 'No reading is available at this instant.'
  switch (metric) {
    case 'loss':
      if (first === 0) return 'The model shows no loss of sensitivity at this instant.'
      if (second === third)
        return 'The fast and slow responses contribute equally to sensitivity loss.'
      return (
        (second > third! ? 'The fast' : 'The slow') +
        ' response accounts for more of the sensitivity loss.'
      )
    case 'limit':
      return first < third!
        ? 'The observer needs a brighter star than at baseline.'
        : 'The effective limit matches the baseline.'
    case 'light':
    case 'dose': {
      const [direct, sky] = metric === 'light' ? [first, second] : [second, third!]
      const what = metric === 'light' ? 'illuminance at the eye' : 'accumulated exposure'
      if (direct === 0 && sky === 0) return 'The model shows zero ' + what + '.'
      if (direct === sky) return 'Direct and scattered light contribute equally to ' + what + '.'
      return (direct > sky ? 'Direct' : 'Scattered') + ' light contributes more to ' + what + '.'
    }
    case 'glare':
      if (first === second) return 'The glare veil and sky flash have equal luminance.'
      return first > second
        ? 'The glare veil is brighter than the sky flash.'
        : 'The sky flash is brighter than the glare veil.'
  }
}
