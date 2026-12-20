import type { Engine } from './deviceCandidate.ts'

export const showers = ['GEM', 'PER'] as const
export const models = ['empirical', 'classical', 'thermal'] as const

export const replayMatrix = showers.flatMap((shower) =>
  models.map((model) => ({
    shower,
    model,
    title: shower + ' ' + model,
  })),
)

export type ReplayCase = (typeof replayMatrix)[number]

export function casesFor(engine: Engine) {
  return replayMatrix.filter(
    ({ shower, model }) =>
      engine === 'chromium' || model === 'empirical' || (shower === 'GEM' && model === 'thermal'),
  )
}

export const readings = [
  'Entry',
  'Flight model',
  'Reference field',
  'Height',
  'Air-relative speed',
  'Emitted optical power',
  'Received magnitude',
  'Reference field chance',
  'Simulated outcome',
  'Watching best path',
]
