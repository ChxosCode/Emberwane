import type { ExampleId } from '../observer/examples'

// Share a single ordinary catalog between Explore and Find. The technical
// launches are still available to the local research surface.
export const observingVisits = {
  Meteors: ['watch', 'watchPerseids', 'moonlit', 'fireball', 'landscapes'],
  Skies: ['winter', 'sky', 'galaxy'],
  Comets: ['cometNeowise', 'cometHaleBopp', 'cometMcnaught'],
} satisfies Record<string, ExampleId[]>
export const publicVisits = new Set<ExampleId>(Object.values(observingVisits).flat())
