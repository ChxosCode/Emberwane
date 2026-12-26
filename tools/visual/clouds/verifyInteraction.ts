// Deterministic D.2 checks at the same bookmarks as the interactive study.
// These measurements assume an open horizon, excluding panorama and gain.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import type { ObservingConditions } from '../../../src/simulation/visibility/environment'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <fresh directory>')
const out = resolve(values.out)
Object.defineProperty(globalThis, 'location', {
  value: { search: '?phase=d2' },
  configurable: true,
})

const { initialSettings, scenes, site, scenario } = await import('./scenes')
const { interactionField } = await import('./interaction')
const { assessMeteor, recoveryStudy, targetHip } = await import('./d2Observer')
const { directCrossing } = await import('./measurements')
const { defaults } = await import('../aurora/settings')
const { observeAt } = await import('../../../src/astronomy/observation')
const { parseCatalog } = await import('../../../src/renderer/catalog')
const { environment } = await import('../../../src/simulation/visibility/environment')
const { cloudEnvironment, createCloudLighting } =
  await import('../../../src/simulation/clouds/environment')
const { createSurfaceModel } = await import('../../../src/simulation/surfaces/lighting')
const { evaluateSky } = await import('../../../src/simulation/surfaces/harmonics')

const catalog = parseCatalog(await readFile('src/assets/catalog-hyg41.csv', 'utf8'))
const target = catalog.find((s) => s.hip === targetHip)
assert(target)
function setup(sceneId: string) {
  const scene = scenes.find((s) => s.id === sceneId)
  assert(scene)
  const settings = initialSettings(scene)
  assert.equal(settings.art, 'evolved')
  const field = interactionField(settings)
  assert(field)
  settings.profileLeft = 'high'
  assert.deepEqual(interactionField(settings), field)
  const conditions: ObservingConditions = {
    ...scenario(scene).sky.conditions,
    atmosphere: 2,
    ...(scene.source === 'AF02' && {
      aurora: {
        ...defaults,
        revision: 1,
        enabled: true,
        motionOriginUtcMs: scene.startUtcMs,
        placement: { kind: 'oval' },
        seed: 222,
        kp: 3,
        form: 'curtain',
      },
    }),
  }
  return {
    sceneId,
    scene,
    conditions,
    field,
    terrain: null,
    star: target!,
    treatment: 'integrated' as const,
  }
}

const sample = createCloudLighting()
function lightAt(id: string, seconds?: number) {
  const { field, scene, conditions } = setup(id)
  const utc = scene.startUtcMs + (seconds === undefined ? scene.peakMs : seconds * 1000)
  const base = environment(observeAt({ site: site(scene), epochUtcMs: utc }, 0), conditions)
  const env = cloudEnvironment(base, field, utc)
  const model = env.clouds!
  const display = sample(base, field, utc)
  sample(base, field, utc + 21600000)
  assert.deepEqual(sample(base, field, utc), display)
  const light = createSurfaceModel().lighting([], null, env)
  const ambientLux = evaluateSky(light.ambient, { x: 0, y: 0, z: 1 })[3]
  // The daytime Moon in CL45 grazes the horizon at about 0.6 degrees.
  // The fast integration undersamples those very long slant paths. Keep
  // both errors visible and check each shot's principal disk independently.
  const sunError = Math.abs(display.sun - model.sun)
  const moonError = Math.abs(display.moon - model.moon)
  const primary = id === 'CL44' ? moonError : id === 'CL45' ? sunError : null
  const relativeLux = Math.abs(display.baselineLux / light.baselineLux - 1)
  assert(Math.max(sunError, moonError) < 0.05, id + ' disk quadrature including shallow paths')
  if (primary !== null) assert(primary < 0.01, id + ' principal disk quadrature')
  assert(relativeLux < 0.1 && light.baselineLux > 0, id + ' ground quadrature')
  return {
    id,
    utc,
    sun: model.sun,
    moon: model.moon,
    ambientLux,
    baselineLux: light.baselineLux,
    clearZenith: base.zenith,
    zenith: env.zenith,
    display,
    sunError,
    moonError,
    primary,
    moonAltitudeDeg: base.moon.altitudeDeg,
    relativeLux,
  }
}
const city = lightAt('CL47'),
  rural = lightAt('CL48'),
  aurora = lightAt('CL49')
assert(city.display.diffuse > 1 && rural.display.diffuse < 1)
assert(aurora.display.auroraLux > 0 && aurora.display.aurora < 1)
const persistent = [
  city,
  rural,
  aurora,
  ...[0, 8, 13, 18].map((t) => lightAt('CL44', t)),
  ...[0, 8, 28].map((t) => lightAt('CL45', t)),
  ...[0, 8, 28].map((t) => lightAt('CL23', t)),
]
const sightings = ['CL06', 'CL43', 'CL50', 'CL52'].map((id) => {
  const input = setup(id)
  const clear = assessMeteor({ ...input, treatment: 'clear' })
  const direct = assessMeteor({ ...input, treatment: 'direct' })
  const integrated = assessMeteor(input)
  assert.equal(integrated.emissionMs, clear.emissionMs)
  assert.equal(integrated.receivedMag, direct.receivedMag)
  assert.equal(integrated.draw, clear.draw)
  assert.equal(integrated.seen, integrated.draw < integrated.referenceProbability)
  assert.deepEqual(assessMeteor({ ...input, field: null }), clear)
  if (id !== 'CL52') {
    const reference = directCrossing(input.field, input.conditions.extinction).cloudy
    assert(
      reference &&
        Math.abs(reference.utc - integrated.receivedMs) < 2 &&
        Math.abs(reference.magnitude - integrated.receivedMag) < 0.01,
    )
  }
  const manual = { ...input, conditions: { ...input.conditions, limit: 6.5 } }
  assert.deepEqual(assessMeteor(manual), assessMeteor({ ...manual, treatment: 'direct' }))
  return { id, clear, direct, integrated }
})
function flashStudy(id: string) {
  const input = setup(id)
  const at = recoveryStudy(input)
  const flash = at(input.scene.startUtcMs + input.scene.peakMs)
  const later = at(flash.peak + 20000)
  const final = at(flash.peak + 60000)
  assert.deepEqual(at(flash.peak + 20000), later)
  assert.equal(flash.observers[0]!.recovered, final.observers[0]!.recovered)
  return { id, flash, later, final }
}
const hidden = flashStudy('CL46'),
  moving = flashStudy('CL51')
assert(hidden.flash.diffuseLux > hidden.flash.directLux)
assert(moving.later.pass! < 0.2 && moving.final.pass! > 0.9)
const summary = {
  maxPrincipalDiskError: Math.max(...persistent.map((r) => r.primary ?? 0)),
  maxAllDiskError: Math.max(...persistent.map((r) => Math.max(r.sunError, r.moonError))),
  maxHorizontalLuxRelativeError: Math.max(...persistent.map((r) => r.relativeLux)),
  cityDiffuse: city.display.diffuse,
  ruralDiffuse: rural.display.diffuse,
  auroraRetained: aurora.display.aurora,
  sightings: sightings.length,
  hiddenDirectLux: hidden.flash.directLux,
  hiddenScatteredLux: hidden.flash.diffuseLux,
  targetHip,
  pass20s: moving.later.pass,
  pass60s: moving.final.pass,
}
await mkdir(out, { recursive: true })
await writeFile(
  join(out, 'results.json'),
  JSON.stringify({ summary, persistent, sightings, hidden, moving }, null, 2),
  { flag: 'wx' },
)
console.log(summary)
