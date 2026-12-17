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
  modelColors,
  modelDashes,
  modelLabels,
  type Metric,
} from './plot'
import { eyeMetrics, eyeValue, signed, type EyeMetric } from './recoveryPlot'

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
  if (utcMs < solution.onsetMs) return 'Not started'
  return utcMs >= solution.endMs ? 'Ended' : 'Unavailable'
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
      value: sample && metricValue(metric, sample, observer, optics.conditions.extinction, terrain),
      label: sample
        ? formatMetric(metric, sample, observer, optics, terrain)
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
