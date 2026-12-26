import { GraphicsError } from '../skyAssets'
import type { createCloudLayer } from './productionLayer'

// Preparing an observation can be asynchronous. Its first staged draw and
// all later draws must be synchronous, even after a WebGL context recovery.
// Cache only the factory. Each live renderer owns its own GPU resources.
let factory: typeof createCloudLayer | undefined

/** Only the diffuse target changes size with cloud quality. Retrying a
 * smaller profile cannot repair a failed sky, panorama or shader. */
export class CloudBufferError extends GraphicsError {
  constructor(cause: unknown) {
    super('allocation', cause)
  }
}

export async function prepareCloudRenderer() {
  factory ??= (await import('./productionLayer')).createCloudLayer
}

export function mountCloudRenderer(...args: Parameters<typeof createCloudLayer>) {
  if (!factory) throw new GraphicsError('draw')
  return factory(...args)
}
