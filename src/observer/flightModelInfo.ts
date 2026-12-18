import { modelReason, type ModelSupport, type ShowerDefinition } from '../simulation/showers'
import type { Model } from '../simulation/solutions'
import { metrics, type Metric } from './plot'
import type { ElementGraph } from './elementPlot'
import type { FlashGraph } from './flashPlot'

const levels: Record<ModelSupport['confidence'], string> = {
  observational: 'Calibrated',
  experimental: 'Experimental',
  synthetic: 'Synthetic',
}

// Choosing a sky requires support for every population. An inspected entry
// can use the calibration for its own population even in a mixed shower.
export function modelInfo(shower: ShowerDefinition, model: Model, populationId?: string) {
  const key = model === 'experiment' ? 'thermal' : model
  const reason = modelReason(shower, key, populationId)
  if (reason) return { confidence: 'Unavailable', description: reason, reason }
  if (model === 'experiment')
    return {
      confidence: 'Modified trial',
      description:
        'Hypothetical flight using your edits. The original sky and sighting statistics stay unchanged.',
      reason,
    }
  const confidence = new Set<string>()
  const descriptions = new Set<string>()
  for (const population of shower.populations) {
    if (populationId && population.id !== populationId) continue
    const support = population.models?.[key] ?? shower.models[key]
    if (!support) continue // modelReason has already checked availability.
    confidence.add(levels[support.confidence])
    descriptions.add(support.description)
  }
  const label = [...confidence].join(' / ')
  const description = [...descriptions].join(' ')
  return {
    confidence: label,
    description: description.startsWith(label) ? description : label + ' · ' + description,
    reason,
  }
}

// Illumination, surface and element curves describe a single solution. Keep
// the ordinary selection intact while comparing power across models instead.
export function cardQuantity(
  selected: Metric,
  flash: Pick<FlashGraph, 'metric'> | null,
  elements: Pick<ElementGraph, 'metric'> | null,
) {
  const fallback = !!(flash || elements)
  const metric = fallback ? 'power' : selected
  return {
    metric,
    fallback,
    label: fallback ? 'Emitted power at cursor' : metrics[metric][1] + ' at cursor',
  }
}
