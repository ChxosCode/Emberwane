import { GraphicsError } from '../skyAssets'
import type { createCloudLayer } from './productionLayer'

// Preparing an observation can be asynchronous. Its first staged draw and
// all later draws must be synchronous, even after a WebGL context recovery.
// Cache only the factory. Each live renderer owns its own GPU resources.
let factory: typeof createCloudLayer | undefined
export async function prepareCloudRenderer() {
  factory ??= (await import('./productionLayer')).createCloudLayer
}

export function mountCloudRenderer(...args: Parameters<typeof createCloudLayer>) {
  if (!factory) throw new GraphicsError('draw')
  return factory(...args)
}
