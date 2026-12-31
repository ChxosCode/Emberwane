import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  type Texture,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Vector2,
  Vector3,
} from 'three'
import { DEG, horizontalToEnu, type Horizontal } from '../astronomy/frames'
import { shadowFor } from '../astronomy/lunarEclipse'
import { magnitude, type Vec3 } from '../astronomy/vector'
import type { FlashField } from '../simulation/illumination/types'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import { luminance, stellarLimit, type Environment } from '../simulation/visibility/environment'
import type { AuroraLight } from './auroraLight'

// Rows include both the horizon and zenith. Columns wrap continuously at north.
// The coarse background is smooth. Disks and narrow glows use exact directions.
const COLUMNS = 90
const ROWS = 31
const EXTINCTION_SAMPLES = 256

function setDirection(target: Vector3, enu: Vec3) {
  return target.set(enu.x, enu.z, -enu.y)
}

function setHorizontal(target: Vector3, direction: Horizontal) {
  return setDirection(target, horizontalToEnu(direction))
}

function table(width: number, height: number, channels: 1 | 4) {
  const data = new Uint16Array(width * height * channels)
  // RGBA16F and R16F are filterable in core WebGL 2, including when the
  // optional floating-point *render target* extension is unavailable.
  const texture = new DataTexture(
    data,
    width,
    height,
    channels === 1 ? RedFormat : RGBAFormat,
    HalfFloatType,
  )
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return { data, texture }
}

export function createIllumination() {
  const sky = table(COLUMNS, ROWS, 4)
  sky.texture.wrapS = RepeatWrapping
  const threshold = table(COLUMNS, ROWS, 1)
  threshold.texture.wrapS = RepeatWrapping
  const air = table(EXTINCTION_SAMPLES, 1, 1)
  const uniforms = {
    skyLight: { value: sky.texture },
    starLimit: { value: threshold.texture },
    auroraField: { value: null as DataTexture | null },
    auroraResponse: { value: null as DataTexture | null },
    auroraWeights: { value: new Vector2() },
    flashLight: { value: null as DataTexture | null },
    flashScale: { value: 0 },
    airLoss: { value: air.texture },
    sun: { value: new Vector3(0, -1, 0) },
    sunRadius: { value: 0 },
    moon: { value: new Vector3(0, -1, 0) },
    moonRadius: { value: 0 },
    // Scale is presentation-only. Physical sky, foreground and cloud lighting
    // continue to consume the unscaled angular radii above.
    diskScale: { value: new Vector2(1, 1) },
    diskGlare: { value: 0 },
    lunarSun: { value: new Vector3() },
    worldToLunar: { value: new Matrix3() },
    lunarSurface: { value: null as Texture | null },
    lunarMapped: { value: false },
    moonPhase: { value: 0 },
    eclipseOffset: { value: new Vector3() },
    eclipseAxis: { value: new Vector3() },
    eclipseRadii: { value: new Vector2() },
    eclipseLight: { value: 1 },
  }
  let previous: Environment | null = null
  let extinction = -1
  let lastFlash: FlashField | null = null
  let flash: ReturnType<typeof table> | undefined

  // The optional layer owns the two textures. Changing just the interpolation
  // weights must not invalidate the far more expensive background sky.
  function setAurora(light: AuroraLight | null) {
    uniforms.auroraField.value = light?.texture ?? null
    uniforms.auroraResponse.value = light?.response ?? null
    if (light) uniforms.auroraWeights.value.set(1 - light.mix, light.mix)
    else uniforms.auroraWeights.value.set(0, 0)
  }

  // A field covers the whole sky. Reuse its upload on paused camera
  // changes. A new sample may share the previous sample's CPU buffer,
  // so use the frame object itself as the cache key.
  function setFlash(field: FlashField | null) {
    if (lastFlash === field) return uniforms.flashScale.value > 0
    lastFlash = field
    uniforms.flashScale.value = 0
    if (!field || !field.gain) return false
    const { rgba, width, height, gain } = field
    let peak = 0
    for (let i = 0; i < rgba.length; i++) peak = Math.max(peak, Math.abs(rgba[i]!))
    if (!peak) return false
    if (flash?.texture.image.width !== width || flash.texture.image.height !== height) {
      flash?.texture.dispose()
      flash = table(width, height, 4)
      flash.texture.wrapS = RepeatWrapping
      uniforms.flashLight.value = flash.texture
    }
    // Even bright meteors can have a faint opposite hemisphere. Shift
    // the field into normal half-float range before any interpolation.
    // Undo this scale in GLSL, including the independent alpha channel.
    const scale = 1024 / peak
    for (let i = 0; i < rgba.length; i++) flash.data[i] = DataUtils.toHalfFloat(rgba[i]! * scale)
    uniforms.flashScale.value = gain / scale
    flash.texture.needsUpdate = true
    return true
  }

  function setEnvironment(environment: Environment | null) {
    if (environment === previous) return
    const last = previous
    previous = environment
    // Whole-second geometry, in the same east/up/south basis as the
    // lunar surface. Clear the shadow even on a switch to the demo.
    const eclipse = environment?.conditions.moonlight && environment.eclipse
    if (environment && eclipse) {
      const { axis, offset } = shadowFor(environment.sky, eclipse)
      uniforms.eclipseAxis.value.set(axis.x, axis.y, axis.z)
      uniforms.eclipseOffset.value.set(offset.x, offset.y, offset.z)
      uniforms.eclipseRadii.value.set(eclipse.umbraKm, eclipse.penumbraKm)
      uniforms.eclipseLight.value = environment.eclipseLight
    } else {
      uniforms.eclipseAxis.value.set(0, 0, 0)
      uniforms.eclipseOffset.value.set(0, 0, 0)
      uniforms.eclipseRadii.value.set(0, 0)
      uniforms.eclipseLight.value = 1
    }
    if (!environment) return
    const { moon, conditions, sky: snapshot } = environment
    if (conditions.sunlight) {
      setHorizontal(uniforms.sun.value, snapshot.sun)
      uniforms.sunRadius.value = Math.asin(695700 / magnitude(snapshot.sunEciKm))
    } else {
      uniforms.sun.value.set(0, -1, 0)
      uniforms.sunRadius.value = 0
    }
    setHorizontal(uniforms.moon.value, moon)
    setDirection(uniforms.lunarSun.value, moon.sunDirectionEnu)
    // The weather receiver also weights diffuse fill by phase. A hidden
    // Moon contributes neither direct light nor a share of that fill.
    uniforms.moonPhase.value = conditions.moonlight ? moon.fraction : 0
    uniforms.moonRadius.value = conditions.moonlight ? (moon.diameterDeg * DEG) / 2 : 0
    if (extinction !== conditions.extinction) {
      extinction = conditions.extinction
      // Concentrate samples near the steepest part of the curve.
      for (let i = 0; i < EXTINCTION_SAMPLES; i++) {
        const altitudeDeg = 90 * (i / (EXTINCTION_SAMPLES - 1)) ** 2
        air.data[i] = DataUtils.toHalfFloat(extinctionMag(altitudeDeg, extinction))
      }
      air.texture.needsUpdate = true
    }
    // Disk positions and phase still move each second. Only the physical
    // background and stellar threshold tables can survive a change of UTC.
    if (
      last?.clearAltitudeOnly &&
      environment.clearAltitudeOnly &&
      last.conditions.skyMag === conditions.skyMag &&
      last.conditions.extinction === conditions.extinction
    )
      return
    let i = 0
    for (let y = 0; y < ROWS; y++) {
      const altitudeDeg = (90 * y) / (ROWS - 1)
      for (let x = 0; x < COLUMNS; x++) {
        const light = environment.clearSample({ azimuthDeg: (360 * x) / COLUMNS, altitudeDeg })
        // stellarLimit uses the reference 0.2 mag zenith loss. Convert it
        // to an apparent (post-transmission) limit, independent of the
        // observer's manual threshold, sensitivity, seed and gaze.
        threshold.data[i / 4] = DataUtils.toHalfFloat(stellarLimit(luminance(light.skyMag)) + 0.2)
        sky.data[i++] = DataUtils.toHalfFloat(light.skyMag)
        sky.data[i++] = DataUtils.toHalfFloat(light.moonFraction)
        sky.data[i++] = DataUtils.toHalfFloat(light.sunFraction)
        sky.data[i++] = DataUtils.toHalfFloat(light.artificialFraction)
      }
    }
    sky.texture.needsUpdate = true
    threshold.texture.needsUpdate = true
  }

  return {
    uniforms,
    setEnvironment,
    setFlash,
    setAurora,
    dispose() {
      uniforms.lunarSurface.value?.dispose()
      sky.texture.dispose()
      threshold.texture.dispose()
      air.texture.dispose()
      flash?.texture.dispose()
    },
  }
}

export type Illumination = ReturnType<typeof createIllumination>['uniforms']
