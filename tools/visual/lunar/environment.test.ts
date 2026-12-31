import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'
import { expect, it } from 'vitest'
import { observeAt } from '../../../src/astronomy/observation'
import {
  defaultConditions,
  environment,
  luminance,
} from '../../../src/simulation/visibility/environment'
import { cloudField, defaultClouds } from '../../../src/simulation/clouds/config'
import { surfaceDisks } from '../../../src/simulation/surfaces/lighting'
import { environmentScripts, environmentShaders } from './environment'

// Exercise the actual transformed environment and receiver together, without
// a browser, filesystem bundle, or production changes. Vary only total flux.
async function lightFixture() {
  const entry = resolve('src/simulation/visibility/environment.ts')
  const output = await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    plugins: [
      {
        name: 'test-eclipse-light',
        enforce: 'pre',
        resolveId(id) {
          if (id.endsWith('/visual/lunar/display.ts')) return '\0test-transmission'
        },
        load(id) {
          if (id === '\0test-transmission')
            return 'export let value=1;export function set(n){value=n} export function moonlightFactor(){return value}'
        },
        transform(source, id) {
          const file = id.split('/src/').at(-1)!
          const patch = environmentScripts[file]
          if (!patch) return
          const code = patch(source)
          return id === entry
            ? code +
                "\nexport {set} from '../../../tools/visual/lunar/display.ts'\nexport { surfaceDisks } from '../surfaces/lighting'"
            : code
        },
      },
    ],
    build: { write: false, lib: { entry, formats: ['es'], fileName: 'eclipse-test' } },
  })
  const bundle = Array.isArray(output) ? output[0] : output
  if (!bundle || !('output' in bundle)) throw Error('Missing lighting bundle')
  const js = bundle.output[0]
  if (!js || js.type !== 'chunk') throw Error('Missing lighting fixture')
  const url = 'data:text/javascript;base64,' + Buffer.from(js.code).toString('base64')
  return import(/* @vite-ignore */ url) as Promise<{
    environment: typeof environment
    surfaceDisks: typeof surfaceDisks
    set: (value: number) => void
  }>
}

it('changes the clear and cloudy sky and surface beams once, with no stale light on a paused switch', async () => {
  const fixture = await lightFixture()
  const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
  const epochUtcMs = Date.UTC(2025, 2, 14, 6, 59)
  const sky = observeAt({ site, epochUtcMs }, 0)
  const conditions = { ...defaultConditions, atmosphere: 2 as const }
  const weather = cloudField({ ...defaultClouds(), enabled: true }, epochUtcMs, site.elevationM)
  for (const settings of [conditions, { ...conditions, weather }]) {
    const plain = environment(sky, settings)
    fixture.set(1)
    const full = fixture.environment(sky, settings)
    expect(full.zenith).toEqual(plain.zenith)
    fixture.set(0.25)
    const partial = fixture.environment(sky, settings)
    expect(partial.moon).toEqual(plain.moon)
    const moonlight = (env: typeof full) => luminance(env.zenith.skyMag) * env.zenith.moonFraction
    const rest = (env: typeof full) => luminance(env.zenith.skyMag) - moonlight(env)
    expect(moonlight(partial) / moonlight(plain)).toBeCloseTo(0.25, 10)
    expect(rest(partial) / rest(plain)).toBeCloseTo(1, 10)
    expect(partial.zenith.limit).toBeGreaterThan(plain.zenith.limit)
    expect(partial.clouds?.moon).toBe(plain.clouds?.moon)
    const lux = (env: typeof full) => fixture.surfaceDisks(env)[0]!.normalLux
    expect(lux(partial) / lux(full)).toBeCloseTo(0.25, 10)
    expect(lux(full)).toBe(surfaceDisks(plain)[0]!.normalLux)
    fixture.set(1)
    expect(fixture.environment(sky, settings).zenith).toEqual(full.zenith)
    expect(lux(partial) / lux(full)).toBeCloseTo(0.25, 10)
  }
  // At the same instant in Tokyo the Sun is above the horizon. The
  // unobservable eclipse must never dim local daylight.
  const tokyo = observeAt(
    {
      site: { latitudeDeg: 35.6762, longitudeDeg: 139.6503, elevationM: 40 },
      epochUtcMs,
    },
    0,
  )
  fixture.set(0.0001)
  const day = environment(tokyo, conditions)
  const testDay = fixture.environment(tokyo, conditions)
  expect(day.zenith.sunFraction).toBeGreaterThan(0.9)
  expect(testDay.zenith).toEqual(day.zenith)
  expect(fixture.surfaceDisks(testDay)).toEqual(surfaceDisks(day))
})

it('attenuates only the phase-based terms in the ambient landscape and weather shaders', () => {
  const shader = (file: string) =>
    environmentShaders[file]!(readFileSync(resolve('src/renderer', file), 'utf8'))
  expect(shader('shaders/terrain.frag.glsl')).toContain('moonPhase * moonPhase * eclipseLight')
  expect(shader('clouds/receiver.glsl')).toContain('phase*phase*eclipseLight')
  expect(shader('clouds/light.frag.glsl')).toContain('moonPhase*moonPhase*eclipseLight')
  expect(environmentShaders['shaders/clearSky.glsl']).toBeUndefined()
  expect(environmentShaders['shaders/stars.vert.glsl']).toBeUndefined()
})
