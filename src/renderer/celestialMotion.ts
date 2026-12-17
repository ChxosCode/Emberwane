import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three'
import { horizontalToEnu, type Basis, type Horizontal } from '../astronomy/frames'
import { lunarFrame } from '../astronomy/lunarOrientation'
import { lunarAt } from '../astronomy/lunar'
import { observeAt, type SkySnapshot } from '../astronomy/observation'
import type { Illumination } from './illumination'

// ENU (east, north, up) → the renderer's (east, up, south).
function skyRotation([i, j, k]: Basis) {
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().set(i.x, j.x, k.x, 0, i.z, j.z, k.z, 0, -i.y, -j.y, -k.y, 0, 0, 0, 0, 1),
  )
}

function vector(angle: Horizontal) {
  const { x, y, z } = horizontalToEnu(angle)
  return new Vector3(x, z, -y)
}

function anchor(sky: SkySnapshot) {
  const moon = lunarAt(sky)
  const { x, y, z } = moon.sunDirectionEnu
  return {
    sky,
    time: sky.utcMs,
    lunarSurface: skyRotation(lunarFrame(sky)),
    rotation: skyRotation(sky.eciToEnu),
    sun: vector(sky.sun),
    moon: vector(moon),
    lunarSun: new Vector3(x, z, -y),
  }
}

/** Whole-second samples still own science and atmosphere. Render between
 * exact endpoints without integrating frame deltas or reading a wall clock. */
export function celestialMotion(illumination: Illumination) {
  const stars = new Matrix3(),
    galaxy = new Matrix3()
  const orientation = new Quaternion(),
    change = new Quaternion()
  const matrix = new Matrix4()
  let from: ReturnType<typeof anchor> | undefined
  let to: ReturnType<typeof anchor> | undefined
  let previous: SkySnapshot | null = null
  let inverse = new Quaternion()
  let galactic = new Quaternion()
  let diffuseStep = -1
  function reset(snapshot: SkySnapshot | null) {
    if (previous === snapshot) {
      diffuseStep = -1
      return
    }
    const last = previous
    previous = snapshot
    diffuseStep = -1
    if (!snapshot) {
      from = to = undefined
      change.identity()
      return
    }
    from = to?.time === snapshot.utcMs && last?.site === snapshot.site ? to : anchor(snapshot)
    to = anchor(observeAt({ site: snapshot.site, epochUtcMs: snapshot.utcMs }, 1))
    inverse = from.rotation.clone().invert()
    galactic = skyRotation(snapshot.galacticToEnu)
    sample(snapshot.utcMs, 1)
  }

  // Refresh the costly diffuse pass only as the projected drift becomes
  // appreciable. UTC buckets, not frame history, determine the result.
  function sample(utcMs: number, focalLengthPx: number) {
    if (!from || !to) return false
    const fraction = Math.min(1, Math.max(0, (utcMs - from.time) / 1000))
    orientation.slerpQuaternions(from.rotation, to.rotation, fraction)
    change.multiplyQuaternions(orientation, inverse)
    stars.setFromMatrix4(matrix.makeRotationFromQuaternion(orientation))

    const steps = Math.max(1, Math.ceil((focalLengthPx * 0.000073) / 0.18))
    const step = Math.floor(fraction * steps) / steps
    if (step === diffuseStep) return false
    diffuseStep = step
    orientation
      .slerpQuaternions(from.rotation, to.rotation, step)
      .multiply(inverse)
      .multiply(galactic)
    galaxy.setFromMatrix4(matrix.makeRotationFromQuaternion(orientation)).transpose()
    if (illumination.sunRadius.value > 0)
      illumination.sun.value.lerpVectors(from.sun, to.sun, step).normalize()
    illumination.moon.value.lerpVectors(from.moon, to.moon, step).normalize()
    illumination.lunarSun.value.lerpVectors(from.lunarSun, to.lunarSun, step).normalize()
    orientation.slerpQuaternions(from.lunarSurface, to.lunarSurface, step)
    illumination.worldToLunar.value
      .setFromMatrix4(matrix.makeRotationFromQuaternion(orientation))
      .transpose()
    return true
  }
  return {
    reset,
    sample,
    stars,
    galaxy,
    change,
    get nextSnapshot() {
      return to?.sky ?? null
    },
  }
}
