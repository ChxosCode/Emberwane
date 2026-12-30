import valley8k from '../assets/landscapes/mountain-valley-8192.webp'
import valley4k from '../assets/landscapes/mountain-valley-4096.webp'
import valleyMask from '../assets/landscapes/mountain-valley-mask.png'
import prairie8k from '../assets/landscapes/open-prairie-8192.webp'
import prairie4k from '../assets/landscapes/open-prairie-4096.webp'
import prairieMask from '../assets/landscapes/open-prairie-mask.png'
import valleyPreview from '../assets/landscapes/valley-preview.png'
import prairiePreview from '../assets/landscapes/prairie-preview.png'
import {
  defaultLandscape,
  landscapes,
  type LandscapeId,
  type PanoramaId,
} from '../landscapes/registry'
import { clearHorizon, type Terrain } from '../landscapes/obstruction'
import { loadCatalog, type Catalog } from './catalog'

export type GraphicsIssue =
  | 'catalog'
  | 'landscape'
  | 'webgl'
  | 'renderer'
  | 'draw'
  | 'horizon'
  | 'texture-limit'
  | 'allocation'
  | 'shader'
  | 'lost'

export class GraphicsError extends Error {
  constructor(
    readonly issue: GraphicsIssue,
    cause?: unknown,
  ) {
    super(issue, { cause })
  }
}

/** Only a failed GPU allocation can justify retrying a smaller display asset.
 * Keep transport, validation and lost-context failures visible to the caller. */
export class LandscapeAllocationError extends GraphicsError {
  constructor() {
    super('allocation')
  }
}

export type LandscapeQuality = 'auto' | 'compact' | 'high'
export type ActiveQuality = Exclude<LandscapeQuality, 'auto'>

export interface LandscapeAssets {
  readonly id: LandscapeId
  readonly image: HTMLImageElement | ImageBitmap | null
  readonly mask: Terrain | null
}

export interface LandscapeTier {
  readonly tier: ActiveQuality
  readonly fallback: boolean
}

export type InstalledLandscape = LandscapeAssets & LandscapeTier

// Keep the committed bitmap available for a lost context. ImageBitmap.close()
// is idempotent, including if the same switch is cancelled during teardown.
export function releaseLandscape({ image }: LandscapeAssets) {
  if (image && 'close' in image) image.close()
}

export interface SkyAssets {
  readonly catalog: Catalog
  readonly landscape: InstalledLandscape
}

type ImageSource = readonly [url: string, width: number, height: number]

interface LandscapeSources {
  readonly preview: string
  readonly panorama: ImageSource
  readonly compact: ImageSource
  readonly mask: ImageSource
}

function canonical(id: PanoramaId, url: string): ImageSource {
  const { width, height } = landscapes[id].mask
  return [url, width, height]
}

export const landscapeSources: Readonly<Record<PanoramaId, LandscapeSources>> = {
  'mountain-valley': {
    preview: valleyPreview,
    panorama: [valley8k, 8192, 2040],
    compact: [valley4k, 4096, 1020],
    mask: canonical('mountain-valley', valleyMask),
  },
  'open-prairie': {
    preview: prairiePreview,
    panorama: [prairie8k, 8192, 1638],
    compact: [prairie4k, 4096, 819],
    mask: canonical('open-prairie', prairieMask),
  },
}

// Remember only the failed source names. Retry skips cached error responses
// and invalid decodes while healthy visits still reuse immutable assets.
const failedSources = new Set<string>()

// The HTML image fallback has no cache mode. Give its retry a fresh URL.
function loadImage(
  [url, width, height]: ImageSource,
  signal: AbortSignal,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const image = new Image()
    function abort() {
      image.removeAttribute('src')
      reject(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
    const fail = () => {
      signal.removeEventListener('abort', abort)
      if (!signal.aborted) failedSources.add(url)
      reject(new GraphicsError('landscape'))
    }
    image.onerror = fail
    image.onload = () => {
      if (image.naturalWidth !== width || image.naturalHeight !== height) return fail()
      signal.removeEventListener('abort', abort)
      failedSources.delete(url)
      resolve(image)
    }
    if (failedSources.has(url)) {
      const fresh = new URL(url, document.baseURI)
      fresh.searchParams.set('retry', String(Date.now()))
      image.src = fresh.href
    } else image.src = url
  })
}

// Decide once per activation so rotating a phone or dragging an editor never
// triggers a network request. Match the renderer's DPR cap and allow high-DPI
// tablets to benefit from the larger texture.
function preferCompact() {
  if (typeof window === 'undefined') return false
  const pixels = window.innerWidth * window.innerHeight * Math.min(window.devicePixelRatio, 2) ** 2
  return pixels < (window.matchMedia('(pointer: coarse)').matches ? 2_000_000 : 700_000)
}

export function panoramaSource(
  id: PanoramaId,
  maxTextureSize: number,
  quality: LandscapeQuality,
): LandscapeTier & { readonly image: ImageSource }
export function panoramaSource(
  id: LandscapeId,
  maxTextureSize: number,
  quality: LandscapeQuality,
): LandscapeTier & { readonly image?: ImageSource }
export function panoramaSource(
  id: LandscapeId,
  maxTextureSize: number,
  quality: LandscapeQuality,
): LandscapeTier & { readonly image?: ImageSource } {
  if (id === 'open-sky') return { tier: 'compact', fallback: false }
  const files = landscapeSources[id]
  const fits = ([, width, height]: ImageSource) => Math.max(width, height) <= maxTextureSize
  const compact = quality === 'compact' || (quality === 'auto' && preferCompact())
  if (compact || !fits(files.panorama)) {
    if (!fits(files.compact)) throw new GraphicsError('texture-limit')
    return { image: files.compact, tier: 'compact', fallback: !compact }
  }
  return { image: files.panorama, tier: 'high', fallback: false }
}

async function loadBitmap([url, width, height]: ImageSource, signal: AbortSignal) {
  try {
    const response = await fetch(url, {
      signal,
      cache: failedSources.has(url) ? 'reload' : 'default',
    })
    if (!response.ok) throw new GraphicsError('landscape')
    const blob = await response.blob()
    signal.throwIfAborted()
    const image = await createImageBitmap(blob, {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
    if (signal.aborted || image.width !== width || image.height !== height) {
      image.close()
      signal.throwIfAborted()
      throw new GraphicsError('landscape')
    }
    failedSources.delete(url)
    return image
  } catch (cause) {
    if (!signal.aborted) failedSources.add(url)
    throw cause
  }
}

export type LoadTerrain = (id: LandscapeId, signal: AbortSignal) => Promise<Terrain>

export async function loadLandscape(
  id: LandscapeId,
  signal: AbortSignal,
  source?: ImageSource,
  terrain: LoadTerrain | Terrain | null = null,
): Promise<LandscapeAssets> {
  signal.throwIfAborted()
  if (id === 'open-sky') return { id, image: null, mask: clearHorizon }
  source ??= landscapeSources[id].panorama
  // A new scene loads its mask alongside the panorama. Display-only
  // changes retain the validated terrain, including a demo's deferred null.
  const canonicalMask = typeof terrain === 'function' ? terrain(id, signal) : terrain
  if (typeof createImageBitmap !== 'function') {
    const [image, mask] = await Promise.all([loadImage(source, signal), canonicalMask])
    return { id, image, mask }
  }
  // A cached panorama can decode while the observer verifies the horizon.
  // Neither image becomes visible until both parts of this visit are ready.
  const bitmap = loadBitmap(source, signal)
  // HTMLImageElement.decode on the mask can outlive a canceled fetch.
  // Release a finished panorama without waiting for that unrelated decode.
  let cancel: () => void
  const canceled = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
  })
  try {
    const [image, mask] = await Promise.race([Promise.all([bitmap, canonicalMask]), canceled])
    signal.throwIfAborted()
    return { id, image, mask }
  } catch (cause) {
    // The horizon can fail before or after the independent decode finishes.
    void bitmap.then(
      (image) => image.close(),
      () => {},
    )
    throw cause
  } finally {
    signal.removeEventListener('abort', cancel!)
  }
}

export async function skyAssets(
  signal: AbortSignal,
  maxTextureSize: number,
  openingTerrain: LoadTerrain | null,
  openingLandscape: LandscapeId = defaultLandscape,
): Promise<SkyAssets> {
  signal.throwIfAborted()
  const { image, tier, fallback } = panoramaSource(openingLandscape, maxTextureSize, 'auto')
  const loading = loadLandscape(openingLandscape, signal, image, openingTerrain).catch(
    (cause: unknown) => {
      signal.throwIfAborted()
      if (cause instanceof GraphicsError) throw cause
      throw new GraphicsError('landscape', cause)
    },
  )
  try {
    const [landscape, catalog] = await Promise.all([
      loading,
      loadCatalog(signal).catch((cause: unknown) => {
        throw new GraphicsError('catalog', cause)
      }),
    ])
    return { landscape: { ...landscape, tier, fallback }, catalog }
  } catch (error) {
    // A failed catalog can race either side of the bitmap decode.
    void loading.then(releaseLandscape, () => {})
    throw error
  }
}
