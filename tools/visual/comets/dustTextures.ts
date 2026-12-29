import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Vector2 } from 'three'
import { createDustCache } from './dustCache'
import { dustSize, historyDays, type DustRequest, type DustFrame } from './dustProtocol'
import { withGuide } from './historicalDust'
import { dustStudy, redrawDust } from './dustStatus'
import type { Settings } from './bridge'

const diagnosticId = { off: 0, age: 1, synchrones: 2, syndynes: 3, axes: 4, primary: 5 }

function texture() {
  const image = new DataTexture(new Uint8Array(4 * dustSize * dustSize), dustSize, dustSize)
  image.minFilter = LinearMipmapLinearFilter
  image.magFilter = LinearFilter
  image.generateMipmaps = true
  image.needsUpdate = true
  return image
}

export function dustTextures() {
  const cache = createDustCache(() => redrawDust.value?.())
  const uniforms = {
    earlierDust: { value: texture() },
    laterDust: { value: texture() },
    dustCoverage: { value: 0 },
    dustRadii: { value: new Vector2() },
    dustBlend: { value: 0 },
    dustGuide: { value: 0 },
    reverseMotion: { value: new Vector2() },
  }
  const uploads = new WeakMap<DataTexture, { source: Uint8Array; guide: Settings['diagnostic'] }>()
  function upload(image: DataTexture, frame: DustFrame, diagnostic: Settings['diagnostic']) {
    const guide = diagnostic === 'synchrones' || diagnostic === 'syndynes' ? diagnostic : 'off'
    const last = uploads.get(image)
    if (last?.source === frame.data && last.guide === guide) return
    const data = guide === 'off' ? frame.data : withGuide(frame, guide)
    uploads.set(image, { source: frame.data, guide })
    image.image = { width: dustSize, height: dustSize, data }
    image.needsUpdate = true
  }
  function hide() {
    uniforms.dustCoverage.value = 0
    dustStudy.ready = false
    dustStudy.pending = false
    dustStudy.error = ''
  }
  function update(request: DustRequest, diagnostic: Settings['diagnostic'], angle: number) {
    const maps = cache.read(request)
    Object.assign(dustStudy, cache.stats, {
      ready: !!maps,
      retry: cache.retry,
      maxAgeDays: historyDays[request.id],
    })
    uniforms.dustGuide.value = diagnosticId[diagnostic]
    uniforms.reverseMotion.value.set(Math.sin(angle), Math.cos(angle))
    if (!maps) {
      uniforms.dustCoverage.value = 0
      dustStudy.particles = dustStudy.clippedFraction = dustStudy.coverageDeg = 0
      return
    }
    const { before, after, mix } = maps
    const now = mix < 0.5 ? before : after
    dustStudy.particles = now.particles
    dustStudy.coverageDeg = now.coverageDeg
    dustStudy.clippedFraction = now.clippedFraction
    if (
      uploads.get(uniforms.laterDust.value)?.source === before.data ||
      uploads.get(uniforms.earlierDust.value)?.source === after.data
    ) {
      const old = uniforms.earlierDust.value
      uniforms.earlierDust.value = uniforms.laterDust.value
      uniforms.laterDust.value = old
    }
    upload(uniforms.earlierDust.value, before, diagnostic)
    upload(uniforms.laterDust.value, after, diagnostic)
    uniforms.dustCoverage.value = Math.max(before.coverageDeg, after.coverageDeg)
    uniforms.dustRadii.value.set(before.coverageDeg, after.coverageDeg)
    uniforms.dustBlend.value = mix
  }
  return {
    uniforms,
    update,
    hide,
    dispose() {
      cache.dispose()
      uniforms.earlierDust.value.dispose()
      uniforms.laterDust.value.dispose()
      if (dustStudy.retry === cache.retry) hide()
    },
  }
}
