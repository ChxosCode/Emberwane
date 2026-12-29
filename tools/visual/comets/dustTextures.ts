import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Vector2 } from 'three'
import { createDustCache } from '../../../src/astronomy/comets/dustCache'
import {
  dustSize,
  historyDays,
  type DustRequest,
  type DustFrame,
} from '../../../src/astronomy/comets/dustProtocol'
import { withGuide } from '../../../src/astronomy/comets/historicalDust'
import { dustStudy, redrawDust } from './dustStatus'
import type { Settings } from './bridge'
import { cometPerformance } from './renderPolicy'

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
  let visible = false
  let stale = false
  const cache = createDustCache((changed, built) => {
    if (built) cometPerformance.builds++
    // A speculative neighbor updates the readout without waking a parked sky.
    if (!visible) return
    const { ms, count, bytes } = cache.stats
    Object.assign(dustStudy, { ms, count, bytes })
    if (changed) {
      stale = true
      redrawDust.value?.()
    }
  })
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
    cometPerformance.uploads++
  }
  function hide() {
    visible = false
    stale = false
    uniforms.dustCoverage.value = 0
    dustStudy.ready = false
    dustStudy.pending = false
    dustStudy.error = ''
  }
  function update(request: DustRequest, diagnostic: Settings['diagnostic'], angle: number) {
    visible = true
    stale = false
    const maps = cache.read(request)
    if (!maps && !dustStudy.pending && cache.stats.pending) cometPerformance.misses++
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
    get stale() {
      return stale
    },
    dispose() {
      cache.dispose()
      uniforms.earlierDust.value.dispose()
      uniforms.laterDust.value.dispose()
      if (dustStudy.retry === cache.retry) hide()
    },
  }
}
