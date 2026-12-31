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
import { transformEnvironment } from './environment'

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
            return 'export const display={reference:true};export function set(reference){display.reference=reference}'
        },
        transform(source, id) {
          const file = id.split('/src/').at(-1)!
          if (file !== 'simulation/visibility/environment.ts') return
          const code = transformEnvironment(source)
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
    set: (reference: boolean) => void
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
    fixture.set(true)
    const full = fixture.environment(sky, settings)
    expect(full.zenith).toEqual(plain.zenith)
    fixture.set(false)
    const eclipsed = fixture.environment(sky, settings)
    const expected = environment(sky, { ...settings, lunarEclipses: 1 })
    expect(eclipsed.eclipseLight).toBeGreaterThan(0)
    expect(eclipsed.eclipseLight).toBeLessThan(0.001)
    expect(eclipsed.zenith).toEqual(expected.zenith)
    expect(eclipsed.moon).toEqual(plain.moon)
    const moonlight = (env: typeof full) => luminance(env.zenith.skyMag) * env.zenith.moonFraction
    const rest = (env: typeof full) => luminance(env.zenith.skyMag) - moonlight(env)
    if (!eclipsed.clouds)
      expect(moonlight(eclipsed) / moonlight(plain)).toBeCloseTo(expected.eclipseLight, 10)
    expect(rest(eclipsed) / rest(plain)).toBeCloseTo(1, 10)
    expect(eclipsed.zenith.limit).toBeGreaterThan(plain.zenith.limit)
    expect(eclipsed.clouds?.moon).toBe(plain.clouds?.moon)
    const lux = (env: typeof full) => fixture.surfaceDisks(env)[0]!.normalLux
    expect(lux(eclipsed)).toBeCloseTo(surfaceDisks(expected)[0]!.normalLux, 10)
    expect(lux(full)).toBe(surfaceDisks(plain)[0]!.normalLux)
    fixture.set(true)
    expect(fixture.environment(sky, settings).zenith).toEqual(full.zenith)
    expect(lux(eclipsed)).toBeCloseTo(surfaceDisks(expected)[0]!.normalLux, 10)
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
  fixture.set(false)
  const day = environment(tokyo, conditions)
  const testDay = fixture.environment(tokyo, conditions)
  expect(day.zenith.sunFraction).toBeGreaterThan(0.9)
  expect(testDay.zenith).toEqual(day.zenith)
  expect(fixture.surfaceDisks(testDay)).toEqual(surfaceDisks(day))
})

it('attenuates only the phase-based terms in the ambient landscape and weather shaders', () => {
  const shader = (file: string) => readFileSync(resolve('src/renderer', file), 'utf8')
  expect(shader('shaders/terrain.frag.glsl')).toContain('moonPhase * moonPhase * eclipseLight')
  expect(shader('clouds/receiver.glsl')).toContain('phase*phase*eclipseLight')
  expect(shader('clouds/light.frag.glsl')).toContain('moonPhase*moonPhase*eclipseLight')
  expect(shader('shaders/clearSky.glsl')).not.toContain('eclipseLight')
  expect(shader('shaders/stars.vert.glsl')).not.toContain('eclipseLight')
})
