// Synthetic open-sky reference planes at the Chicago site. Neither the
// illustrated panorama nor any display gain enters this numerical study.
import assert from 'node:assert/strict'
import { observeAt } from '../../astronomy/observation'
import { exposurePresets } from '../appearance'
import { flights, observer, site } from '../illumination/examples'
import { createFlashField, defaultFlash, sampleFlash } from '../illumination'
import { defaultConditions, environment } from '../visibility/environment'
import {
  createSurfaceModel,
  defaultSurface,
  evaluateSky,
  integrateSky,
  materials,
  measureSurface,
  surfaceNormal,
  type SurfaceBeam,
} from './index'

const physical = { ...defaultFlash, mode: 'physical' } as const
const grid = createFlashField()
const model = createSurfaceModel()
const round = (v: number) => Number(v.toPrecision(5))
const env = environment(observeAt({ site, epochUtcMs: flights.reference.peakMs }, 0))
const k = env.conditions.extinction
function sample(flight: typeof flights.trial, ms = flight.peakMs, exposed = false, extinction = k) {
  const beams: SurfaceBeam[] = []
  const source = sampleFlash(
    flight,
    ms,
    observer,
    physical,
    extinction,
    exposed ? exposurePresets.observation : exposurePresets.instant,
    null,
    undefined,
    (b) => beams.push(b),
  )
  const field = grid(source.sources, physical, extinction, site.elevationM)
  return { field, beams, source }
}
console.log('At intrinsic peak • instantaneous horizontal plane • 18% reflectance')
console.table(
  Object.entries(flights).map(([name, f]) => {
    const { beams, field, source } = sample(f)
    const light = model.lighting(beams, field, env)
    const r = measureSurface(light, defaultSurface)
    assert.equal(r.directLux, source.horizontalLux)
    assert(Math.abs(r.addedLux + r.baselineLux - r.totalLux) < 1e-12)
    assert(Math.abs(r.addedCdM2 * Math.PI - 0.18 * r.addedLux) < 1e-12)
    const original = light.scattered.slice()
    sample(f, f.peakMs + 10)
    const replay = sample(f)
    assert.deepEqual(replay.beams, beams)
    assert.deepEqual(model.lighting(replay.beams, replay.field, env).scattered, original)
    return {
      name,
      directMicroLux: round(r.directLux * 1e6),
      skyMicroLux: round(r.scatteredLux * 1e6),
      baselineMicroLux: round(r.baselineLux * 1e6),
      addedMicroLux: round(r.addedLux * 1e6),
      increasePct: round((100 * r.addedLux) / r.baselineLux),
      reflectedIncreaseMicroCdM2: round(r.addedCdM2 * 1e6),
    }
  }),
)

console.log(
  'Scattered light vs positive-cosine integration of the same field • 456 orientations per case',
)
console.table(
  Object.entries(flights).map(([name, f]) => {
    const { beams, field, source } = sample(f)
    const light = model.lighting(beams, field, env)
    const low = light.scattered.slice()
    low.fill(0, 9 * 4)
    const errors = [[], []] as [number[], number[]]
    for (let tiltDeg = 0; tiltDeg <= 90; tiltDeg += 5) {
      for (let angle = 0; angle < 360; angle += 15) {
        const n = surfaceNormal({ tiltDeg, azimuthDeg: source.direction!.azimuthDeg + angle })
        const reference = integrateSky(field!, n)[3]
        assert(reference > 0)
        errors[0].push(100 * Math.abs(evaluateSky(low, n)[3] / reference - 1))
        errors[1].push(100 * Math.abs(evaluateSky(light.scattered, n)[3] / reference - 1))
      }
    }
    const mean = (v: number[]) => round(v.reduce((a, b) => a + b, 0) / v.length)
    assert(Math.max(...errors[1]) < 5)
    return {
      name,
      mean9: mean(errors[0]),
      max9: round(Math.max(...errors[0])),
      mean18: mean(errors[1]),
      max18: round(Math.max(...errors[1])),
    }
  }),
)

const trial = sample(flights.trial)
const sourceAz = trial.source.direction!.azimuthDeg
const light = model.lighting(trial.beams, trial.field, env)
console.log('1 kg trial • 45° slopes • additional reflected luminance in µcd/m²')
console.table(
  [sourceAz, sourceAz + 180].map((azimuthDeg, i) => {
    const surface = { ...defaultSurface, azimuthDeg, tiltDeg: 45 }
    const r = measureSurface(light, surface)
    if (i === 1) assert.equal(r.directLux, 0)
    assert(r.scatteredLux > 0)
    return {
      face: i ? 'away' : 'toward',
      directMicroLux: round(1e6 * r.directLux),
      skyMicroLux: round(1e6 * r.scatteredLux),
      ...Object.fromEntries(
        Object.entries(materials).map(([key, m]) => [
          key,
          round(1e6 * measureSurface(light, { ...surface, reflectance: m.reflectance }).addedCdM2),
        ]),
      ),
    }
  }),
)
const vacuum = sample(flights.trial, flights.trial.peakMs, false, 0)
assert.equal(vacuum.field, null)
assert(vacuum.source.horizontalLux > trial.source.horizontalLux)
console.log('Holding the flash fixed while varying the background • level surface')
console.table(
  [
    ['dark', 2026, 8, 21.7],
    ['urban', 2026, 8, 17],
    ['moonlit', 2024, 8, 21.7],
    ['twilight', 2026, 13, 21.7],
  ].map(([name, y, h, m]) => {
    const sky = environment(
      observeAt({ site, epochUtcMs: Date.UTC(Number(y), 11, 14, Number(h)) }, 0),
      { ...defaultConditions, skyMag: Number(m) },
    )
    const v = measureSurface(model.lighting(trial.beams, trial.field, sky), defaultSurface)
    return {
      name,
      baselineMicroLux: round(1e6 * v.baselineLux),
      increasePct: round((100 * v.addedLux) / v.baselineLux),
    }
  }),
)
console.log('50 ms shutter • 10 warmups, 100 changing frames • CPU time in ms')
console.table(
  Object.entries(flights).map(([name, f]) => {
    const all: number[] = [],
      extra: number[] = []
    for (let i = -10; i < 100; i++) {
      const start = performance.now()
      const { beams, field } = sample(f, f.peakMs + 2 * (i - 50), true)
      const before = performance.now()
      const receiver = measureSurface(model.lighting(beams, field, env), defaultSurface)
      const end = performance.now()
      assert(Number.isFinite(receiver.totalLux))
      if (i >= 0) {
        all.push(end - start)
        extra.push(end - before)
      }
    }
    for (const list of [all, extra]) list.sort((a, b) => a - b)
    return {
      name,
      surfaceP50: round(extra[50]!),
      surfaceP95: round(extra[95]!),
      withSkyP50: round(all[50]!),
      withSkyP95: round(all[95]!),
    }
  }),
)
