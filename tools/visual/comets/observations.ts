import { checkSamples } from '../../../src/astronomy/comets/data/photometryChecks'
import type { CometId } from '../../../src/astronomy/comets/catalog'

export interface VisualEstimate {
  readonly id: CometId
  readonly utcMs: number
  readonly magnitude: number
  readonly source: string
  readonly role: 'fit' | 'check'
  readonly estimateCount: number
  readonly observerCount: number
  readonly observerDays: number
  readonly instruments: readonly string[]
  /** Original ICQ magnitude method codes, separate from the instrument column. */
  readonly methods: readonly string[]
}

function instruments(codes: string) {
  const labels = []
  if (codes.includes('E')) labels.push('Unaided eye')
  if (codes.includes('B')) labels.push('Binoculars')
  if (/[LRT]/.test(codes)) labels.push('Telescope')
  if (codes.includes('A')) labels.push('Camera lens')
  return labels
}

// Validation markers are never fed back into a fit.
export const observations: readonly VisualEstimate[] = checkSamples.map(
  ([
    id,
    instant,
    magnitude,
    page,
    estimateCount,
    observerCount,
    observerDays,
    scopes,
    methods,
  ]) => ({
    id,
    utcMs: Date.parse(instant),
    magnitude,
    source: page === null ? 'Comet Observations' : 'ICQ · p. ' + page,
    role: 'check',
    estimateCount,
    observerCount,
    observerDays,
    instruments: instruments(scopes),
    methods: [...methods],
  }),
)
