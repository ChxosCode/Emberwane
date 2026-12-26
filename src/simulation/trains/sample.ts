import { enuDirectionToEcef } from '../../astronomy/earth'
import { enuToHorizontal, type Horizontal } from '../../astronomy/frames'
import { add, magnitude, subtract } from '../../astronomy/vector'
import { elements } from '../composition'
import { redden } from '../emission'
import { beamFraction, type DirectBeam } from '../flights/transmission'
import { receivedIntensity, type FlightObserver } from '../flights/observer'
import { scale } from '../physics/path'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { emptyInventory, field, stride } from './deposition'
import { illuminate, trainColor } from './light'
import { measure, type Projected } from './measure'
import { checkSettings, windAt } from './settings'
import type { TrainRecord, TrainSample, TrainSettings } from './types'

/** Evaluate transport directly from the original Earth-fixed ray. Wind is
 * horizontal in each endpoint's own local tangent plane, never the camera's. */
export function sampleTrain(
  record: TrainRecord,
  utcMs: number,
  settings: TrainSettings,
  observer: FlightObserver,
  extinction: number,
  blocked?: (dir: Horizontal) => boolean,
  directBeam?: DirectBeam,
): TrainSample {
  checkSettings(settings)
  if (!Number.isFinite(utcMs) || !Number.isFinite(extinction) || extinction < 0)
    throw new RangeError('Invalid train sample')
  const a = record.deposits
  const point = (distance: number) =>
    add(record.originEcefKm, scale(record.directionEcef, distance))
  function transport(
    distance: number,
    heightKm: number,
    latitudeDeg: number,
    longitudeDeg: number,
    ageS: number,
  ) {
    const original = point(distance)
    const wind = windAt(settings.wind, heightKm)
    if (!ageS || (!wind.eastMS && !wind.northMS)) return { original, moved: original }
    const velocity = enuDirectionToEcef(
      { x: wind.eastMS, y: wind.northMS, z: 0 },
      { latitudeDeg, longitudeDeg, elevationM: 1000 * heightKm },
    )
    return { original, moved: add(original, scale(velocity, ageS / 1000)) }
  }
  const activeMg = emptyInventory()
  const projected: Projected[] = []
  let afterglow = 0,
    persistent = 0,
    intrinsic = 0
  for (let i = 0; i < a.length; i += stride) {
    const start = a[i + field.start]!
    if (utcMs <= start) continue
    const emission = illuminate(a, i, utcMs, settings)
    const { fraction, ageS, heightKm, light } = emission
    for (const name of elements) activeMg[name] += fraction * a[i + field[name]]!
    intrinsic += light
    if (light < 1e-30) continue
    const d0 = a[i + field.d0]!,
      d1 = d0 + fraction * (a[i + field.d1]! - d0)
    const left = transport(
      d0,
      a[i + field.h0]!,
      a[i + field.lat0]!,
      a[i + field.lon0]!,
      (utcMs - start) / 1000,
    )
    // A forming packet ends at the current head with zero drift, so it
    // needs no interpolation of longitude across the date line.
    const right = transport(
      d1,
      a[i + field.h1]!,
      a[i + field.lat1]!,
      a[i + field.lon1]!,
      Math.max(0, utcMs - a[i + field.end]!) / 1000,
    )
    const span = subtract(right.moved, left.moved)
    const fullLength = a[i + field.d1]! - d0
    const u = fullLength ? (a[i + field.center]! - d0) / fullLength : 0.5
    const center = add(left.moved, scale(span, u))
    const { enu, occluded } = observer.direction(center)
    if (occluded || enu.z < 0) continue
    const range = magnitude(enu)
    if (!range) continue
    const dir = enuToHorizontal(enu)
    if (blocked?.(dir)) continue
    const loss = extinctionMag(dir.altitudeDeg, extinction)
    // The weather acts on this packet after transport, at the observation
    // instant. Its deposition time and original position still govern drift.
    const beam = directBeam ? beamFraction(directBeam, enu, utcMs) : 1
    const factor = receivedIntensity(transmission(loss), range) * beam
    const flux = light * factor
    if (!flux) continue
    afterglow += emission.afterglow * factor
    persistent += emission.persistent * factor
    const original = add(left.original, scale(subtract(right.original, left.original), u))
    const startEnu = observer.direction(left.moved).enu
    const endEnu = observer.direction(right.moved).enu
    const segment = {
      branchId: record.branchIds[a[i + field.branch]!]!,
      heightKm,
      core: false,
      originalStartEnu:
        left.original === left.moved ? startEnu : observer.direction(left.original).enu,
      originalEndEnu:
        right.original === right.moved ? endEnu : observer.direction(right.original).enu,
      startEnu,
      endEnu,
      sigmaM: Math.sqrt(settings.radiusM ** 2 + 2 * settings.diffusivity * ageS),
      flux,
      color: redden(trainColor(emission), loss),
    }
    projected.push({
      segment,
      d0,
      d1,
      range,
      center: scale(enu, 1 / range),
      lengthKm: magnitude(span),
      driftM: 1000 * magnitude(subtract(center, original)),
    })
  }
  const flux = afterglow + persistent
  return {
    entryId: record.entryId,
    utcMs,
    activeMg,
    intrinsic,
    afterglow,
    persistent,
    flux,
    segments: projected.map((p) => p.segment),
    ...measure(projected, flux),
  }
}
