import type { Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { bindWeatherLighting } from '../../../src/renderer/clouds/lighting'
export type { InteractionUniforms } from '../../../src/renderer/clouds/lighting'
import { environment, type Environment } from '../../../src/simulation/visibility/environment'
import type { FlashField } from '../../../src/simulation/illumination/types'
import type { FlightFrame } from '../../../src/renderer/flights'
import type { AuroraDisplay } from '../../../src/renderer/aurora'
import type { LandscapeLight } from '../../../src/renderer/landscape'
import type { Terrain } from '../../../src/landscapes/obstruction'
import type { CloudLighting } from '../../../src/simulation/clouds/environment'
import { interactionField, type Treatment } from './interaction'
import { createInteractionFlash, type InteractionFlash } from './d2Flash'
import { current } from './bridge'

export interface D2Snapshot {
  utc: number
  scene: string
  treatment: Treatment
  lighting: CloudLighting
  flash: InteractionFlash['stats'] | null
  base: Environment
  inputs: import('./weather').Settings
}
declare global {
  interface Window {
    cloudLighting?: () => D2Snapshot | undefined
  }
}

export function interactionLighting(terrain: Mesh<PlaneGeometry, ShaderMaterial>) {
  const {
    uniforms,
    prepare: illuminate,
    upload,
    dispose: release,
  } = bindWeatherLighting(terrain.material)
  const flash = createInteractionFlash()
  let last: D2Snapshot | undefined
  const read = () => last
  window.cloudLighting = read
  let prior: Environment | undefined, base: Environment
  let previousAurora: AuroraDisplay | null | undefined
  function prepare(
    utc: number,
    env: Environment | null,
    horizon: Terrain | null,
    aurora: AuroraDisplay | null,
    frame: FlightFrame | undefined,
    field: FlashField | null | undefined,
    surfaces: LandscapeLight | null | undefined,
  ) {
    uniforms.weatherLit.value = false
    upload()
    if (!env || !current) {
      last = undefined
      return { field, surfaces }
    }
    if (env !== prior || previousAurora !== aurora) {
      prior = env
      previousAurora = aurora
      base = environment(env.sky, {
        ...env.conditions,
        atmosphere: 2,
        ...(aurora && { aurora: aurora.settings }),
      })
    }
    const s = current.settings
    const weather = interactionField(s)
    const integrated = s.treatment === 'integrated' && !!weather
    const light = illuminate(base, integrated ? weather : null, utc, horizon, !!aurora)
    // D.1.5 already supplies clear-weather authored flashes. Add eligible
    // generated sources on every comparison path, even away from a fixture.
    const generated = frame?.flights.some(
      (f) => !f.entry.draws && 'model' in f && f.model === 'thermal',
    )
    const emission =
      integrated || generated
        ? flash(frame, base, integrated ? weather : null, light.baselineLux)
        : null
    if (emission) {
      field = emission.field
      surfaces = emission.landscape
      upload(emission.cloud)
    }
    last = {
      scene: current.sceneId,
      inputs: s,
      utc,
      treatment: s.treatment,
      lighting: light,
      flash: emission?.stats ?? null,
      base,
    }
    return { field, surfaces }
  }
  return {
    uniforms,
    prepare,
    dispose() {
      if (window.cloudLighting === read) delete window.cloudLighting
      release()
    },
  }
}
