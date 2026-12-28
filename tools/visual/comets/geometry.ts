// A handful of fixed sightlines for the plate book, not an orbit propagator.
import { observeAt } from '../../../src/astronomy/observation'
import {
  DEG,
  enuToHorizontal,
  horizontalToEnu,
  equatorialToEci,
  rotate,
} from '../../../src/astronomy/frames'
import { dot, type Vec3 } from '../../../src/astronomy/vector'
import { references, type PlateId } from './reference'

export const ids = Object.keys(references) as PlateId[]
export type Field = 72 | 32 | 12

export function view(azimuthDeg: number, altitudeDeg: number) {
  return {
    axis: horizontalToEnu({ azimuthDeg, altitudeDeg }),
    right: horizontalToEnu({ azimuthDeg: azimuthDeg + 90, altitudeDeg: 0 }),
    up: horizontalToEnu({
      azimuthDeg: azimuthDeg + (altitudeDeg > 0 ? 180 : 0),
      altitudeDeg: 90 - Math.abs(altitudeDeg),
    }),
  }
}

// Use apparent equator of date here. Feeding apparent coordinates through the
// catalog's J2000 precession a second time would move the head relative to stars.
export function plate(id: PlateId, degrees: Field) {
  const ref = references[id]
  const sky = observeAt({ site: ref.site, epochUtcMs: Date.parse(ref.utc) }, 0)
  const phi = ref.site.latitudeDeg * DEG
  const h = (sky.localSiderealDeg - ref.ra) * DEG
  const dec = ref.dec * DEG
  const sight = {
    x: -Math.cos(dec) * Math.sin(h),
    y: Math.sin(dec) * Math.cos(phi) - Math.cos(dec) * Math.cos(h) * Math.sin(phi),
    z: Math.sin(dec) * Math.sin(phi) + Math.cos(dec) * Math.cos(h) * Math.cos(phi),
  }
  const check = enuToHorizontal(sight)
  const head = view(ref.az, ref.alt)
  const sun = horizontalToEnu(sky.sun)
  const direction = (v: Vec3) => Math.atan2(dot(v, head.right), dot(v, head.up)) / DEG
  const north = direction(sky.eciToEnu[2])
  const away = ((north - ref.antiSunPA + 540) % 360) - 180
  const sunAxisError = Math.abs(
    Math.atan2(
      Math.sin((away - direction(sun) - 180) * DEG),
      Math.cos((away - direction(sun) - 180) * DEG),
    ) / DEG,
  )
  const elongationError = Math.abs(Math.acos(dot(sun, head.axis)) / DEG - ref.elongation)
  const azError = Math.abs(check.azimuthDeg - ref.az)
  const altError = Math.abs(check.altitudeDeg - ref.alt)
  const [az, alt] = pointing(id, degrees)
  const camera = view(az, alt)
  const tangent = Math.tan((DEG * degrees) / 2)
  // 16:10 rectilinear plates. The star positions and the coma share this projection.
  function project(v: Vec3) {
    const depth = dot(v, camera.axis)
    if (depth <= 0) return null
    return {
      u: 0.5 + dot(v, camera.right) / (3.2 * depth * tangent),
      v: 0.5 - dot(v, camera.up) / (2 * depth * tangent),
    }
  }
  return {
    id,
    degrees,
    cameraAz: az,
    cameraAlt: alt,
    head,
    camera,
    tangent,
    north,
    away,
    sun: sky.sun,
    center: project(head.axis)!,
    checks: { azError, altError, sunAxisError, elongationError },
    star: (raDeg: number, decDeg: number) => {
      const local = rotate(equatorialToEci({ raDeg, decDeg }), sky.eciToEnu)
      const hit = project(local)
      return hit && { ...hit, ...enuToHorizontal(local) }
    },
  }
}

// Hold the camera through comparisons made from the same site. Retain open
// space in the direction of the dust, including after the head has set.
function pointing(id: PlateId, field: Field): [number, number] {
  const r = references[id]
  if (field === 72) return [r.az + 5, 20]
  if (field === 12) return [r.az + 2.7, r.alt + 2.6]
  if (id === 'N1') return [44, 10]
  if (id.startsWith('N')) return [333, 12.5]
  if (id.startsWith('H')) return [317, 15.5]
  return id === 'M1' || id === 'M2' ? [236, 11] : [242, 11]
}

export type FieldDrawing = Omit<ReturnType<typeof plate>, 'star'>

export function sightline(field: FieldDrawing) {
  // Head and camera deliberately have different azimuths and altitudes.
  return { ...field, comet: references[field.id] }
}
export interface Point {
  u: number
  v: number
  altitudeDeg: number
  azimuthDeg: number
  magnitude: number
  color: number
}
