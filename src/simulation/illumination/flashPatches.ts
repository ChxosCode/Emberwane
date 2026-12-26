import type { Vec3 } from '../../astronomy/vector'
import { densityAt, opticalDepth, type DeckFrame, type RegionSample } from '../clouds/field'
import { smooth } from '../clouds/texture'
import { shell } from '../clouds/weather'

// A small placed cloud can fit between every ray of a hemisphere grid. Find
// its footprint in azimuth and sin(elevation), where equal areas correspond
// to equal solid angles. Match the 1.5-radius cutoff used by densityAt.
function footprint(deck: DeckFrame, region: RegionSample) {
  const { layer, radius } = deck
  const mid = shell(radius, layer.base + layer.thickness / 2, region.ray.y)
  const east = mid * region.ray.x + region.shift.x
  const north = -mid * region.ray.z - region.shift.z
  const range = Math.hypot(east, north)
  const extent = region.radius * 1.5
  const sine = (distance: number, h: number) => {
    const q = h * (2 * radius + h) - distance ** 2
    if (q <= 0) return 0
    const up = q / (Math.sqrt(radius ** 2 + q) + radius)
    return up / Math.hypot(distance, up)
  }
  const lower = sine(range + extent, layer.base)
  const upper = sine(Math.max(0, range - extent), layer.base + layer.thickness)
  if (upper <= lower) return
  // Fade broad placements back into the regular grid over approximately
  // one to two texels in diameter, avoiding a hard switch during drift.
  const coarse = smooth(0.09, 0.19, region.radius / Math.hypot(range, layer.base))
  if (coarse === 1) return
  const az = Math.atan2(east, north)
  const span = Math.min(1, extent / range)
  // At zenith the bearing can flip by half a turn and the azimuth span
  // jumps to a full circle. Blend into fixed north-aligned sampling first.
  const overhead = smooth(0.65, 1, span)
  return { region, coarse, lower, upper, az, half: Math.asin(span), overhead }
}

type Patch = NonNullable<ReturnType<typeof footprint>>

const steps = 16

export function flashPatches(deck: DeckFrame) {
  if (!deck.regions.length) return
  const patches: Patch[] = []
  const regions: RegionSample[] = []
  for (const region of deck.regions) {
    const patch = !region.clearing && region.strength > 0 && footprint(deck, region)
    if (patch) {
      patches.push(patch)
      if (patch.coarse) regions.push({ ...region, strength: patch.coarse * region.strength })
    } else regions.push(region)
  }
  if (!patches.length) return
  const background = { ...deck, regions }
  const gaps = regions.filter((r) => r.clearing)
  // Each placement contributes only its incremental opacity, even when an
  // existing bank, another placement or a clearing occupies the same ray.
  patches.sort((a, b) => a.region.seed - b.region.seed)
  function integrate(visit: (eye: Vec3, az: number, opacitySr: number) => void) {
    let before = background
    const samples = new Float64Array(steps)
    let index = 0
    let total = 0
    function local(frame: DeckFrame, x: number, z: number, h: number) {
      const value = densityAt(frame, x, z, h)
      total += value
      samples[index++] = value
      return value
    }
    let added = 0
    function overlap(frame: DeckFrame, x: number, z: number, h: number) {
      const base = densityAt(frame, x, z, h)
      added += Math.max(0, samples[index++]! - base)
      return base
    }
    for (const { region, lower, upper, az, half, overhead } of patches) {
      const isolated = {
        ...deck,
        layer: { ...deck.layer, coverage: 0 },
        regions: [...gaps, region],
      }
      const empty = !before.layer.coverage && before.regions.every((r) => r.clearing)
      // Track the footprint instead of refining the whole sky. Work is
      // normally 81 directions per cloud, twice that in the zenith blend.
      const count = 9
      const dz = (upper - lower) / count
      function sweep(center: number, extent: number, weight: number) {
        if (!weight) return
        const da = (2 * extent) / count
        for (let i = 0; i < count; i++) {
          const angle = center - extent + (i + 0.5) * da
          const x = Math.sin(angle),
            y = Math.cos(angle)
          for (let j = 0; j < count; j++) {
            const z = lower + (j + 0.5) * dz
            const r = Math.sqrt(1 - z * z)
            const ray = { x: r * x, y: z, z: -r * y }
            // Test the placement alone first. Most rays in its bounding
            // rectangle miss the billows entirely. Reuse the same local
            // samples for a single pass over any underlying weather.
            index = 0
            total = 0
            const tau = opticalDepth(isolated, ray, Infinity, steps, local)
            if (!tau) continue
            index = 0
            added = 0
            const base = empty ? 0 : opticalDepth(before, ray, Infinity, steps, overlap)
            // densityAt takes the maximum of co-located formations. Only
            // the fraction extending beyond the old density adds depth.
            const extra = empty ? tau : tau * (added / total)
            const delta = Math.exp(-base) * -Math.expm1(-extra)
            if (delta > 0) visit({ x: ray.x, y: -ray.z, z }, angle, delta * da * dz * weight)
          }
        }
      }
      sweep(az, half, 1 - overhead)
      sweep(0, Math.PI, overhead)
      before = { ...before, regions: [...before.regions, region] }
    }
  }
  return { background, integrate }
}
