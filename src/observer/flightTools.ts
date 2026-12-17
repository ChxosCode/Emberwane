import type { InjectionKey } from 'vue'
import {
  Aperture,
  AudioLines,
  ChartNoAxesCombined,
  FlaskConical,
  Layers,
  Sun,
  Wind,
  type LucideIcon,
} from '@lucide/vue'
import type { InspectorPanel } from './useFlightInspection'

export const fireballCommand: InjectionKey<() => void> = Symbol('tryFireball')

type Destination = Exclude<InspectorPanel, null | 'conditions'>
export type FlightToolId =
  'overview' | 'models' | 'experiment' | 'emission' | 'appearance' | 'illumination' | 'after'
interface FlightTool {
  id: FlightToolId
  label: string
  icon: LucideIcon
  panels: readonly [Destination, ...Destination[]]
  shortcut?: string
  description: string
  requiresThermal?: boolean
}

// First panel is the tool's landing view. Nested panels retain their parent highlight.
export const flightTools: readonly FlightTool[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: ChartNoAxesCombined,
    panels: ['summary', 'observation', 'flight', 'entry'],
    description: 'Visibility, flight data and entry details',
  },
  {
    id: 'models',
    label: 'Models',
    icon: Layers,
    panels: ['info'],
    description: 'Choose a model and compare predictions',
  },
  {
    id: 'experiment',
    label: 'Experiment',
    icon: FlaskConical,
    panels: ['experiment', 'material', 'breakup'],
    description: 'Change mass, material and breakup',
  },
  {
    id: 'emission',
    label: 'Emission',
    icon: AudioLines,
    panels: ['emission'],
    shortcut: 'E',
    description: 'Spectrum, composition and evolution',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: Aperture,
    panels: ['appearance'],
    shortcut: 'A',
    description: 'Exposure, optics and measurement',
  },
  {
    id: 'illumination',
    label: 'Illumination',
    icon: Sun,
    panels: ['illumination'],
    description: 'Sky, landscape and surface lighting',
    requiresThermal: true,
  },
  {
    id: 'after',
    label: 'After flight',
    icon: Wind,
    panels: ['after'],
    description: 'Persistent train and observer recovery',
    requiresThermal: true,
  },
]

export function flightToolFor(panel: InspectorPanel) {
  return flightTools.find((tool) => tool.panels.some((destination) => destination === panel))
}

export function toggleTool(current: InspectorPanel, tool: FlightTool): InspectorPanel {
  return flightToolFor(current) === tool ? null : tool.panels[0]
}
