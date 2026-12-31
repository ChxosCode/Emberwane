import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { lightingReferences, lightingTitles } from '../../e2e/fixtures/lighting'
import { primary, references, revised, winter } from '../../e2e/fixtures/authored'
import { observeAt } from '../astronomy/observation'
import { maskFixture } from '../landscapes/maskFixture'
import { createIllumination } from '../renderer/illumination'
import { createLandscape, type LandscapeLight } from '../renderer/landscape'
import { resolveScenario, type Scenario } from '../scenarios'
import { encodeScenarioFile, readScenarioFile } from '../scenarios/file'
import { destination } from '../scenarios/meteors/placement'
import { exposurePresets } from '../simulation/appearance'
import { flightObserver } from '../simulation/flights/observer'
import { defaultFlash, fieldAt } from '../simulation/illumination'
import { solveTrace } from '../simulation/solutions'
import { defaultSurface, directLight, measureSurface, surfaceNormal } from '../simulation/surfaces'
import { environment, luminance } from '../simulation/visibility/environment'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import { prepareAuthored, type AppliedMeteor } from './authoredSky'
import type { Calculation, CalculationResult } from './flightCalculation'
import { createObservationLighting, createSceneLighting } from './landscape'
import { prepareOpening } from './scenarioActivation'
import { obstructionFor } from './terrain'

// Resolve scenarios through the normal queue, decoder and emission compiler.
// Packaged verification runs the actual worker in all three browser engines.
class TestWorker {
  onmessage!: (message: { data: CalculationResult }) => void
  terminate() {}
  postMessage({ serial, entry, model, experiment, profile, breakup, showerKey }: Calculation) {
    const trace = solveTrace(entry, model, experiment, { profile, ...(breakup && { breakup }) })
    queueMicrotask(() => this.onmessage({ data: { trace, serial, profile, showerKey } }))
  }
}
beforeEach(() => {
  vi.stubGlobal('Worker', TestWorker)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const observer = flightObserver(winter.site)
const masks = {
  'open-sky': obstructionFor(maskFixture('open-sky')),
  'open-prairie': obstructionFor(maskFixture('open-prairie')),
  'mountain-valley': obstructionFor(maskFixture('mountain-valley')),
}
const physical = { ...defaultFlash, mode: 'physical' } as const
const shutter = exposurePresets.observation
const prepare = (s: Scenario) =>
  prepareAuthored(s.meteors, s.sky.epochUtcMs, new AbortController().signal)
const east = { azimuthDeg: 90, altitudeDeg: 40 }
const evidence = process.env.EMBER_LIGHTING_DIR
type Case = keyof typeof lightingReferences

// Reconstruct one exposure independently for each meteor with Flight's physical
// lighting. Accumulate in double precision before comparing the shared float grid.
// Use the sum of absolute signals for signed, nearly cancelling color channels.
function compare(s: Scenario, events: readonly AppliedMeteor[], at: number) {
  const blocked = masks[s.sky.landscapeId]
  const env = environment(
    observeAt(s.sky, Math.floor((at - s.sky.epochUtcMs) / 1000)),
    s.sky.conditions,
  )
  const sample = createObservationLighting()
  const frame = (time: number) => sample(events, time, observer, env, blocked)
  const combined = frame(at)!
  const { light, mode, gain } = combined.landscape
  const field = combined.field!
  const pixels = field.rgba.slice()
  expect(mode).toBe('both')
  expect(gain).toBe(1)
  expect(combined.landscape.multiple).toBe(events.length > 1)
  expect(field.gain).toBe(1)
  const sum = new Float64Array(pixels.length)
  const absolute = new Float64Array(pixels.length)
  const isolated = createSceneLighting()
  const parts = events.map(({ entry, solution, emission }) => {
    const one = isolated(solution, at, observer, env, physical, shutter, emission, blocked, true)!
    one.field!.rgba.forEach((value, i) => {
      sum[i] = sum[i]! + value
      absolute[i] = absolute[i]! + Math.abs(value)
    })
    const { addedLux, directLux, scatteredLux } = measureSurface(one.light!, defaultSurface)
    return {
      id: entry.id,
      addedLux,
      directLux,
      scatteredLux,
      beams: one.beams,
      eastCdM2: fieldAt(one.field!, east),
    }
  })
  let maxError = 0
  pixels.forEach((value, i) => {
    const diff = Math.abs(value - sum[i]!)
    maxError = Math.max(maxError, absolute[i] ? diff / absolute[i]! : diff)
  })
  expect(maxError).toBeLessThan(3e-6)
  assert.deepStrictEqual(
    light.beams,
    parts.flatMap((p) => p.beams),
  )
  const surface = measureSurface(light, defaultSurface)
  const direct = parts.reduce((v, p) => v + p.directLux, 0)
  const diffuse = parts.reduce((v, p) => v + p.scatteredLux, 0)
  expect(surface.directLux).toBeCloseTo(direct, 12)
  expect(Math.abs(surface.scatteredLux / diffuse - 1)).toBeLessThan(3e-6)
  const eastCdM2 = fieldAt(field, east)
  const increasePct = (100 * eastCdM2) / luminance(env.sample(east).skyMag)
  const added = {
    eastCdM2,
    increasePct,
    directLux: surface.directLux,
    scatteredLux: surface.scatteredLux,
  }
  // Leave the active shutter, visit a different exposure and directly seek
  // to the overlap. A field borrows storage, hence the saved copy above.
  expect(frame(at + 120000)).toBeNull()
  frame(at - 100)
  const replay = frame(at)!
  assert.deepStrictEqual(replay.field!.rgba, pixels)
  assert.deepStrictEqual(replay.landscape.light, light)
  return {
    frame,
    added,
    maxError,
    parts: parts.map(({ beams, ...part }) => ({ ...part, beams: beams.length })),
  }
}

// Check the actual shader inputs against each individual ray on a steep
// slope. A horizontal receptor alone misses opposing beam cancellations.
function checkSlopes(landscape: LandscapeLight, tolerance: number) {
  const terrain = createLandscape()
  terrain.update(landscape)
  const { beamCount, beamDirections, beamLights } = terrain.uniforms
  const d = beamDirections.value
  expect(beamCount.value).toBeLessThanOrEqual(8)
  for (const azimuthDeg of [0, 90, 180, 270]) {
    const n = surfaceNormal({ tiltDeg: 70, azimuthDeg })
    const exact = directLight(landscape.light.beams, n)[3]
    let packed = 0
    for (let i = 0; i < 4 * beamCount.value; i += 4) {
      if (d[i + 3]) continue
      const cosine = n.x * d[i]! + n.y * d[i + 1]! + n.z * d[i + 2]!
      packed += Math.max(0, cosine) * beamLights.value[i + 3]!
    }
    expect(Math.abs(packed / exact - 1)).toBeLessThan(tolerance)
  }
}

// Diagnostic only. Exclude setup, head integration, GL draws, UI and workers.
// Sweep UTC even for paused files so a cached frame cannot pass for new work.
function profile(frame: ReturnType<typeof compare>['frame'], at: number) {
  const terrain = createLandscape()
  const times = []
  for (let i = -8; i < 48; i++) {
    const start = performance.now()
    terrain.update(frame(at + 3 * (i - 24))!.landscape)
    if (i >= 0) times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  return { samples: times.length, medianMs: times[24], p95Ms: times[45] }
}

for (const id of Object.keys(lightingReferences) as Case[]) {
  it(
    id + ' reproduces the sum of its isolated physical contributions',
    async () => {
      const s = lightingReferences[id]()
      const file = encodeScenarioFile(lightingTitles[id], s)
      assert(file.ok)
      const review = await readScenarioFile(file.blob)
      assert(review.ok)
      expect(review.value.scenario).toStrictEqual(s)
      const sky = await prepare(review.value.scenario)
      const { solution: meteor } = sky.find(primary)!
      const at = meteor.peakMs
      const { frame, added, maxError, parts } = compare(s, sky.events, at)
      expect(added.eastCdM2).toBeGreaterThan(0)
      expect(added.scatteredLux).toBeGreaterThan(0)
      const bytes = sky.events.reduce((sum, event) => sum + event.bytes, 0)
      expect(bytes).toBeLessThan(32 * 1024 * 1024)
      if (id === 'D02') {
        expect(added.increasePct).toBeCloseTo(101.28633, 4)
        expect(added.directLux * 1e6).toBeCloseTo(11294.0215, 3)
        expect(added.scatteredLux * 1e6).toBeCloseTo(2460.0988, 3)
      }
      if (id === 'D03') {
        const later = sky.events[1]!.solution
        expect(later.entry.utcMs - meteor.entry.utcMs).toBe(300)
        compare(s, sky.events, later.peakMs)
      }
      if (id === 'D04') {
        const beams = frame(at)!.landscape.light.beams
        expect(beams.some((b) => b.color[0] < 0)).toBe(true)
        expect(beams.some((b) => b.color[0] > 1)).toBe(true)
        // Bring the two colors within a single spatial clustering radius.
        // Coalescing them before adding their angular fields loses the tint.
        const close = revised(s, {
          meteors: s.meteors!.map((m) =>
            m.id === primary ? { ...m, placement: destination(s.sky.site, 11.5, 105) } : m,
          ),
        })
        compare(close, (await prepare(close)).events, at)
      }
      if (id === 'D05') {
        for (const event of sky.events) expect(event.solution.system!.branches).toHaveLength(75)
        const split = meteor.system!.events[0]!
        expect(split.kind).toBe('split')
        for (const delta of [-0.25, 0, 0.25])
          compare(s, sky.events, meteor.entry.utcMs + split.elapsedS * 1000 + delta)
      }
      if (id === 'D06') {
        const env = environmentAtPeak(meteor, s.sky.site, s.sky.conditions, winter.shower)
        expect(assessSolution(meteor, observer, env, masks[s.sky.landscapeId]).receivedMag).toBe(
          Infinity,
        )
        expect(
          assessSolution(meteor, observer, env, masks['open-prairie']).receivedMag,
        ).toBeLessThan(0)
        expect(added.directLux).toBe(0)
        const beams = frame(at)!.landscape.light.beams
        expect(beams.length).toBeGreaterThan(0)
        expect(beams.every((beam) => beam.blocked)).toBe(true)
      }
      if (id === 'D07') checkSlopes(frame(at)!.landscape, 1e-5)
      if (id === 'D08') {
        expect(parts).toHaveLength(32)
        checkSlopes(frame(at)!.landscape, 0.05)
      }
      if (evidence) {
        const timings = profile(frame, at)
        const result = { id, at, bytes, added, maxError, parts, timings }
        writeFileSync(join(evidence, id + '.emberwane.json'), await file.blob.text(), {
          flag: 'wx',
        })
        writeFileSync(join(evidence, id + '.json'), JSON.stringify(result, null, 2) + '\n', {
          flag: 'wx',
        })
      }
    },
    20000,
  )
}

it('keeps the direct beam in clear air and excludes the wake, dark and removed events', async () => {
  const s = lightingReferences.D01()
  const { events } = await prepare(s)
  const meteor = events[0]!.solution
  const calendar = observeAt(s.sky, 8)
  const blocked = masks[s.sky.landscapeId]
  const env = environment(calendar, s.sky.conditions)
  const sample = createObservationLighting()
  const clear = environment(calendar, { ...s.sky.conditions, extinction: 0 })
  const transparent = sample(events, meteor.peakMs, observer, clear, blocked)!
  expect(transparent.field).toBeNull()
  const surface = measureSurface(transparent.landscape.light, defaultSurface)
  expect(surface.directLux).toBeGreaterThan(0)
  expect(surface.scatteredLux).toBe(0)
  expect(sample(events, meteor.onsetMs, observer, env, blocked)).toBeNull()
  expect(sample(events, meteor.endMs + 40, observer, env, blocked)).not.toBeNull()
  expect(sample(events, meteor.endMs + 50, observer, env, blocked)).toBeNull()
  expect(sample(events, meteor.peakMs, observer, env, blocked)).not.toBeNull()
  expect(sample([], meteor.peakMs, observer, env, blocked)).toBeNull()
  const dark = (await prepare(references.A07())).find(primary)!
  expect(
    sample([dark], (dark.solution.onsetMs + dark.solution.endMs) / 2, observer, env, blocked),
  ).toBeNull()
})

it.each(['D02', 'D05', 'D08'] as const)(
  '%s reuses a preview flash only at exactly the same instant',
  async (id) => {
    const scenario = lightingReferences[id]()
    const destination = resolveScenario(scenario)
    assert(destination.ok)
    const { landscapeId } = scenario.sky
    const terrain = maskFixture(landscapeId)
    await prepareOpening(destination, {
      signal: new AbortController().signal,
      terrain,
      landscapeId,
      loadTerrain: async () => terrain,
      limit: 8192,
      quality: 'high',
      present({ controls, paint }) {
        const peak = controls.authored!.find(primary)!.solution.peakMs
        const sky = createIllumination()
        const ground = createLandscape()
        const render = vi.fn<Parameters<typeof paint>[0]['render']>(
          (_samples, _frame, _train, field, surfaces) => {
            sky.setFlash(field ?? null)
            ground.update(surfaces ?? null)
          },
        )
        const renderer = {
          setWeather() {},
          setView() {},
          setDiskPresentation() {},
          setSceneTime() {},
          setGuides: () => null,
          render,
        }
        const view = { ...scenario.opening.view }
        const rect = { left: 12, top: 36, width: 800, height: 480 }
        function draw(instant: number, flashes = true, playing = false) {
          paint(renderer, false, false, flashes, null, {
            instant,
            view,
            rect,
            playing,
            rate: 10,
            motions: [],
          })
          return render.mock.calls.at(-1)!
        }
        // Timings include preview preparation and shader inputs, excluding GL and UI.
        if (process.env.EMBER_PROFILE_PREVIEW) {
          const times = []
          for (let i = -8; i < 48; i++) {
            view.azimuth = 148 + 2 * i
            const start = performance.now()
            draw(peak)
            if (i >= 0) times.push(performance.now() - start)
          }
          times.sort((a, b) => a - b)
          console.log({ id, samples: times.length, medianMs: times[24], p95Ms: times[45] })
        }
        const [, , , field, surfaces] = draw(peak)
        assert(field && surfaces?.multiple)
        const pixels = field.rgba.slice()
        view.azimuth = 285
        view.fov = 42
        rect.width = 450
        const turned = draw(peak)
        expect(turned[3]).toBe(field)
        expect(turned[4]).toBe(surfaces)
        expect(draw(peak, false).slice(3)).toEqual([null, null, null, null])
        expect(draw(peak, true, true).slice(3)).toEqual([null, null, null, null])
        expect(draw(peak)[3]!.rgba).toEqual(pixels)
        const later = draw(peak + 0.25)
        expect(later[3]!.rgba).not.toEqual(pixels)
        expect(later[4]).not.toBe(surfaces)
        expect(draw(peak + 10000).slice(3)).toEqual([null, null, null, null])
        expect(draw(peak)[3]!.rgba).toEqual(pixels)
        sky.dispose()
      },
    })
  },
  20000,
)
