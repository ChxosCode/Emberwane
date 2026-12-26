import { DEG, enuToHorizontal, horizontalToEnu, type Horizontal } from '../../astronomy/frames'
import type { Environment } from '../visibility/environment'
import { cloudDirection } from './direct'
import { cloudEnvironment } from './environment'
import { adjustCloudControls, cloudField, type CloudConfig, type CloudValues } from './config'
import {
  displacement,
  editRegion,
  movement,
  placeRegion,
  regionLimit,
  regionPosition,
  type Region,
} from './weather'

type Attributes = Partial<Pick<Region, 'radius' | 'strength' | 'drift'>>
export type CloudEdit =
  | { kind: 'controls'; patch: Partial<CloudValues> }
  | { kind: 'seed'; seed: number }
  | ({ kind: 'place'; type: Region['kind']; direction: Horizontal; id?: number } & Attributes)
  | { kind: 'region'; id: number; patch: Attributes }
  | { kind: 'remove'; id: number }
  | { kind: 'clear' }

function attributes(patch: Attributes): Attributes {
  const result: Attributes = {}
  if (patch.radius !== undefined) {
    if (!Number.isFinite(patch.radius)) throw RangeError('Invalid cloud radius')
    result.radius = Math.max(0.01, Math.min(12, patch.radius))
  }
  if (patch.strength !== undefined) {
    if (!Number.isFinite(patch.strength)) throw RangeError('Invalid cloud strength')
    result.strength = Math.max(0, Math.min(1, patch.strength))
  }
  if (patch.drift !== undefined) result.drift = patch.drift
  return result
}

/** Apply to an immutable portable definition. Anchors use elapsed time
 * from the observation start, including negative pre-roll positions. */
export function editClouds(
  c: CloudConfig,
  edit: CloudEdit,
  elapsedMs: number,
  elevationM = 0,
): CloudConfig {
  if (!Number.isFinite(elapsedMs)) throw RangeError('Invalid cloud edit time')
  switch (edit.kind) {
    case 'controls':
      return adjustCloudControls(c, edit.patch, elapsedMs, elevationM)
    case 'seed':
      if (!Number.isSafeInteger(edit.seed) || edit.seed < 0 || edit.seed > 999999)
        throw RangeError('Invalid weather seed')
      return edit.seed === c.seed ? c : Object.freeze({ ...c, seed: edit.seed })
    case 'clear':
      return c.regions.length ? Object.freeze({ ...c, regions: Object.freeze([]) }) : c
    case 'remove': {
      const regions = c.regions.filter((r) => r.id !== edit.id)
      return regions.length === c.regions.length
        ? c
        : Object.freeze({ ...c, regions: Object.freeze(regions) })
    }
  }
  const existing = c.regions.find((r) => r.id === edit.id)
  let field = cloudField(c, 0, elevationM)
  let patch: Attributes
  if (edit.kind === 'place') {
    const { azimuthDeg, altitudeDeg } = edit.direction
    if (!Number.isFinite(azimuthDeg) || !(altitudeDeg >= 0 && altitudeDeg <= 90)) return c
    if (edit.id === undefined) {
      if (c.regions.length >= regionLimit || c.nextId === Number.MAX_SAFE_INTEGER) return c
    } else if (existing?.kind !== edit.type) return c
    field = placeRegion(
      field,
      'low',
      edit.type,
      cloudDirection(horizontalToEnu(edit.direction)),
      elapsedMs,
      edit.id,
    )
    patch = attributes(edit)
    if (!existing && patch.drift === undefined) patch.drift = edit.type === 'cloud'
  } else {
    if (!existing) return c
    patch = attributes(edit.patch)
    if (
      (patch.radius ?? existing.radius) === existing.radius &&
      (patch.strength ?? existing.strength) === existing.strength &&
      (patch.drift ?? existing.drift) === existing.drift
    )
      return c
  }
  const next = editRegion(field, edit.id ?? c.nextId, patch, elapsedMs)
  return Object.freeze({ ...c, regions: Object.freeze(next.regions), nextId: next.nextId })
}

/** Radius is the apparent transverse half-width at mid-height. The true
 * silhouette depends on the bank shape and its angle above the horizon. */
export function locateRegion(c: CloudConfig, id: number, elapsedMs: number, elevationM = 0) {
  const region = c.regions.find((r) => r.id === id)
  if (!region || !Number.isFinite(elapsedMs)) return null
  const { low, radius } = cloudField(c, 0, elevationM)
  const height = low.base + low.thickness / 2
  const wind = movement(low, elapsedMs / 1000)
  const position = (r: Region) => regionPosition(radius, height, r.ray, displacement(r, wind))
  const center = position(region)
  if (!center) return null
  const { x, y, z } = center.ray
  // Only report a complete clearing through the selected cloud's center.
  // The feathered boundary or a partial opening can leave material there.
  const cleared =
    region.kind === 'cloud' &&
    c.regions.some((r) => {
      if (r.kind !== 'clearing' || r.strength !== 1) return false
      const gap = position(r)
      return !!gap && Math.hypot(gap.x - center.x, gap.z - center.z) <= r.radius * (1 - r.softness)
    })
  return {
    ...enuToHorizontal({ x, y: -z, z: y }),
    radiusDeg: Math.atan2(region.radius, center.distance) / DEG,
    cleared,
  }
}

// Equal solid angle samples. Exclude terrain from both the numerator and
// denominator so changing the camera or FOV cannot change the estimate.
const sampleCount = 384
export function estimateOpenSky(
  env: Environment,
  utcMs: number,
  blocked?: (d: Horizontal) => boolean,
) {
  if (!Number.isFinite(utcMs)) throw RangeError('Invalid sky reading time')
  const optics = env.clouds?.skyOptics
  let visible = 0
  let openCount = 0
  for (let i = 0; i < sampleCount; i++) {
    const d = {
      azimuthDeg: (i * 137.50776405) % 360,
      altitudeDeg: Math.asin((i + 0.5) / sampleCount) / DEG,
    }
    if (blocked?.(d)) continue
    visible++
    if (!optics || optics.ray(cloudDirection(horizontalToEnu(d)), utcMs) >= 0.95) openCount++
  }
  return visible ? openCount / visible : null
}

/** On demand only. The center and full emitting disks use the display-independent
 * scientific probes, which are more expensive than the broad sky estimate. */
export function readCloudConditions(
  env: Environment,
  utcMs: number,
  center: Horizontal,
  blocked?: (d: Horizontal) => boolean,
) {
  const open = estimateOpenSky(env, utcMs, blocked)
  const clouds =
    env.clouds && env.clouds.utcMs !== utcMs
      ? cloudEnvironment(env, env.clouds.weather, utcMs).clouds
      : env.clouds
  const available = (d: Horizontal) => d.altitudeDeg >= 0 && !blocked?.(d)
  return {
    open,
    center: available(center)
      ? (clouds?.optics.ray(cloudDirection(horizontalToEnu(center)), utcMs) ?? 1)
      : null,
    sun: env.conditions.sunlight && available(env.sky.sun) ? (clouds?.sun ?? 1) : null,
    moon: env.conditions.moonlight && available(env.moon) ? (clouds?.moon ?? 1) : null,
    limited: open !== null && open < 0.05,
  }
}
