import valley8k from '../assets/landscapes/mountain-valley-8192.webp'
import valley4k from '../assets/landscapes/mountain-valley-4096.webp'
import valleyMask from '../assets/landscapes/mountain-valley-mask.png'
import prairie8k from '../assets/landscapes/open-prairie-8192.webp'
import prairie4k from '../assets/landscapes/open-prairie-4096.webp'
import prairieMask from '../assets/landscapes/open-prairie-mask.png'
import valleyPreview from '../assets/landscapes/valley-preview.png'
import prairiePreview from '../assets/landscapes/prairie-preview.png'
import { defaultLandscape, landscapes, type LandscapeId } from '../landscapes/registry'
import { loadGalaxy, type GalaxyData } from './galaxy'
import { loadCatalog, type Catalog } from './catalog'

export type GraphicsIssue = 'catalog' | 'landscape' | 'webgl' | 'renderer' | 'draw'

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
    super('landscape')
  }
}

export type LandscapeQuality = 'auto' | 'compact' | 'high'
export type ActiveQuality = Exclude<LandscapeQuality, 'auto'>

export interface LandscapeAssets {
  readonly id: LandscapeId
  readonly image: HTMLImageElement | ImageBitmap
  readonly mask: HTMLImageElement
}

export interface LandscapeTier {
  readonly tier: ActiveQuality
  readonly fallback: boolean
}

export type InstalledLandscape = LandscapeAssets & LandscapeTier

// Keep the committed bitmap available for a lost context. ImageBitmap.close()
// is idempotent, including if the same switch is cancelled during teardown.
export function releaseLandscape({ image }: LandscapeAssets) {
  if ('close' in image) image.close()
}

export interface SkyAssets {
  readonly catalog: Catalog
  readonly galaxy: GalaxyData | null
  readonly landscape: InstalledLandscape
}

type ImageSource = readonly [url: string, width: number, height: number]

interface LandscapeSources {
  readonly preview: string
  readonly panorama: ImageSource
  readonly compact: ImageSource
  readonly mask: ImageSource
}

function canonical(id: LandscapeId, url: string): ImageSource {
  const { width, height } = landscapes[id].mask
  return [url, width, height]
}

export const landscapeSources: Readonly<Record<LandscapeId, LandscapeSources>> = {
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

// A dimensionally valid PNG can fail silhouette validation after decoding.
// The browser can then serve the same unusable image from its document cache.
// Keep the replacement URL for subsequent visits to this landscape as well.
const replacementMasks: Partial<Record<LandscapeId, ImageSource>> = {}
export function discardInvalidLandscape(assets: LandscapeAssets) {
  const url = new URL(assets.mask.src)
  url.searchParams.set('mask-retry', String(Date.now()))
  replacementMasks[assets.id] = canonical(assets.id, url.href)
  assets.mask.removeAttribute('src')
  releaseLandscape(assets)
}

// Validate angular registration before the renderer or a worker can use a
// downloaded image. Cancelling a switch also interrupts the browser load.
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
      reject(new GraphicsError('landscape'))
    }
    image.onerror = fail
    image.onload = () => {
      if (image.naturalWidth !== width || image.naturalHeight !== height) return fail()
      signal.removeEventListener('abort', abort)
      resolve(image)
    }
    image.src = url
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
  id: LandscapeId,
  maxTextureSize: number,
  quality: LandscapeQuality,
): LandscapeTier & { readonly image: ImageSource } {
  const files = landscapeSources[id]
  const fits = ([, width, height]: ImageSource) => Math.max(width, height) <= maxTextureSize
  const compact = quality === 'compact' || (quality === 'auto' && preferCompact())
  if (compact || !fits(files.panorama)) {
    if (!fits(files.compact)) throw new GraphicsError('landscape')
    return { image: files.compact, tier: 'compact', fallback: !compact }
  }
  return { image: files.panorama, tier: 'high', fallback: false }
}

async function fetchImage(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new GraphicsError('landscape')
  return response.blob()
}

export async function loadLandscape(
  id: LandscapeId,
  signal: AbortSignal,
  source = landscapeSources[id].panorama,
  retainedMask?: HTMLImageElement,
): Promise<LandscapeAssets> {
  signal.throwIfAborted()
  const files = landscapeSources[id]
  const canonicalMask = retainedMask ?? loadImage(replacementMasks[id] ?? files.mask, signal)
  if (typeof createImageBitmap !== 'function') {
    const [image, mask] = await Promise.all([loadImage(source, signal), canonicalMask])
    return { id, image, mask }
  }
  // A WebP loaded via HTMLImageElement can force an expensive second,
  // synchronous decode at GPU upload. Decode the blob before the commit.
  const [blob, mask] = await Promise.all([fetchImage(source[0], signal), canonicalMask])
  signal.throwIfAborted()
  const image = await createImageBitmap(blob, {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
  if (signal.aborted || image.width !== source[1] || image.height !== source[2]) {
    image.close()
    signal.throwIfAborted()
    throw new GraphicsError('landscape')
  }
  return { id, image, mask }
}

export async function skyAssets(signal: AbortSignal, maxTextureSize: number): Promise<SkyAssets> {
  signal.throwIfAborted()
  const { image, tier, fallback } = panoramaSource(defaultLandscape, maxTextureSize, 'auto')
  const loading = loadLandscape(defaultLandscape, signal, image).catch((cause: unknown) => {
    signal.throwIfAborted()
    throw new GraphicsError('landscape', cause)
  })
  try {
    const [landscape, galaxy, catalog] = await Promise.all([
      loading,
      loadGalaxy(signal),
      loadCatalog(signal).catch((cause: unknown) => {
        throw new GraphicsError('catalog', cause)
      }),
    ])
    return { landscape: { ...landscape, tier, fallback }, galaxy, catalog }
  } catch (error) {
    // A failed catalog can race either side of the bitmap decode.
    void loading.then(releaseLandscape, () => {})
    throw error
  }
}
