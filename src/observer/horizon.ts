import { landscapes, type LandscapeId, type PanoramaId } from '../landscapes/registry'
import { GraphicsError, landscapeSources, type LoadTerrain } from '../renderer/skyAssets'
import { clearHorizon, InvalidSilhouette, packedChecksum, terrainMask } from './terrain'

async function verifiedImage(id: PanoramaId, signal: AbortSignal, refresh: boolean) {
  const [url, width, height] = landscapeSources[id].mask
  const bytes = landscapes[id].mask.sha256.match(/../g)!.map((pair) => parseInt(pair, 16))
  const response = await fetch(url, {
    signal,
    integrity: 'sha256-' + btoa(String.fromCharCode(...bytes)),
    cache: refresh ? 'reload' : 'default',
  })
  if (!response.ok) throw new Error('Could not load landscape mask')
  const blob = await response.blob()
  signal.throwIfAborted()
  const image = new Image()
  const address = URL.createObjectURL(blob)
  try {
    image.src = address
    await image.decode()
    signal.throwIfAborted()
    if (image.naturalWidth !== width || image.naturalHeight !== height)
      throw new Error('Invalid landscape mask dimensions')
    return image
  } finally {
    URL.revokeObjectURL(address)
  }
}

// One loader per observer, shared by startup, the demo and landscape switches.
// Only a temporary canvas error warrants retaining the decoded source. A
// bad download or an unusable readback needs a fresh copy on the next visit.
export function createTerrainLoader() {
  const refresh = new Set<LandscapeId>()
  let retained: { id: LandscapeId; image: HTMLImageElement } | undefined
  const load: LoadTerrain = async (id, signal) => {
    signal.throwIfAborted()
    if (id === 'open-sky') return clearHorizon
    const { projection, centerAzimuthDeg, mask } = landscapes[id]
    const retry = retained?.id === id ? retained.image : undefined
    retained = undefined
    try {
      const image = retry ?? (await verifiedImage(id, signal, refresh.has(id)))
      signal.throwIfAborted()
      try {
        const terrain = terrainMask(image, projection, centerAzimuthDeg)
        if (packedChecksum(terrain.alpha) !== mask.packedChecksum)
          throw new InvalidSilhouette('Unexpected binary obstruction data')
        refresh.delete(id)
        return terrain
      } catch (error) {
        if (!(error instanceof InvalidSilhouette)) retained = { id, image }
        throw error
      }
    } catch (cause) {
      signal.throwIfAborted()
      if (!retained) refresh.add(id)
      throw new GraphicsError('horizon', cause)
    }
  }
  return {
    load,
    discard() {
      retained = undefined
    },
  }
}
