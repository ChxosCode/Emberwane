import { describe, expect, it } from 'vitest'
import { enuToHorizontal } from '../../astronomy/frames'
import { magnitude, type Vec3 } from '../../astronomy/vector'
import { defaultAppearance, exposurePresets, type ExposureSettings } from '../appearance'
import { appearanceReading } from '../appearance/diagnostics'
import { createArrivals, entryRegion } from '../arrivals'
import { compileComposition, compositionProfiles } from '../composition'
import { compileMaterialEmission } from '../emission/composition'
import { emissionReading, visibleExposureWeight } from '../emission/diagnostics'
import { breakupDefaults } from '../fragmentation'
import {
  componentSolution,
  empiricalSolution,
  motionSolution,
  numericalSolution,
  previousUtc,
  solveMotion,
  solveTrace,
  type FlightSolution,
} from '../solutions'
import { integrateFlight, integrateFrame, type LightSample } from './exposure'
import { createFlight } from './model'
import { flightObserver, receivedIntensity } from './observer'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const observer = flightObserver(site)
const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
const split = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
const original = componentSolution(split, split.system!.branches[0]!.id)!
const daughters = componentSolution(split, split.system!.branches[1]!.id)!
const transfer = original.endMs
const { observation, instant, video, speed } = exposurePresets
const tracked = { ...observation, tracking: true }
const { ci } = compositionProfiles
const light = compileMaterialEmission(
  split,
  compileComposition(split, {
    ...ci,
    preferences: { ...ci.preferences, sodium: 4 },
  }),
  { lines: 0.5, evolution: false },
)

function capture(f: FlightSolution, t: number, e: ExposureSettings) {
  const signals: Parameters<LightSample>[] = []
  integrateFlight(f, observer, t, (...args) => signals.push(args), 0.2, light, e, split)
  return signals
}

describe('Trailing shutter and wake', () => {
  it('normalizes constant point light for short, tapered, long and instantaneous kernels', () => {
    const point = split.sampleMotion(transfer)!
    const stationary: FlightSolution = {
      ...original,
      onsetMs: epoch,
      endMs: transfer,
      sampleMotion: () => point,
    }
    const flux = receivedIntensity(
      point.intensity,
      magnitude(observer.direction(point.position).enu),
    )
    for (const e of [
      observation,
      video,
      speed,
      { ...tracked, shutterMs: 17.25, wake: 0.6, decayMs: 100 },
      { ...observation, shutterMs: 180, decayMs: 5 },
      { ...observation, shutterMs: 0 },
    ]) {
      let main = 0,
        tail = 0
      integrateFlight(
        stationary,
        observer,
        epoch + 300.123,
        (_, h, w) => {
          main += h
          tail += w
        },
        0,
        null,
        e,
      )
      expect((main + tail) / flux).toBeCloseTo(1, 12)
      expect(tail / flux).toBeCloseTo(e.shutterMs === 0 ? 0 : e.wake, 12)
    }
    let half = 0
    integrateFlight(
      stationary,
      observer,
      epoch + 8,
      (_, h) => {
        half += h
      },
      0,
      null,
      video,
    )
    expect(half / flux).toBeCloseTo(0.5, 12)
    let taper = 0
    integrateFlight(
      stationary,
      observer,
      epoch + 8,
      (_, h) => {
        taper += h
      },
      0,
      null,
      { ...video, taper: true },
    )
    expect(taper / flux).toBeCloseTo(0.75, 12)
  })
  it('enforces finite support and valid exposure settings', () => {
    for (const invalid of [
      { shutterMs: 180.1 },
      { shutterMs: NaN },
      { shutterMs: -1 },
      { wake: Infinity },
      { wake: -0.1 },
      { decayMs: 0 },
    ])
      expect(() => capture(split, transfer, { ...observation, ...invalid })).toThrow(RangeError)
    for (const e of [video, tracked, instant]) {
      const end = transfer + (e.wake ? 180 : e.shutterMs)
      expect(capture(original, end, e)).toHaveLength(0)
      expect(capture(original, previousUtc(end), e).length).toBeGreaterThan(0)
    }
    expect(capture(split, epoch - 1, tracked)).toHaveLength(0)
    expect(capture(daughters, transfer, video)).toHaveLength(0)
    const ended = appearanceReading(
      original,
      observer,
      transfer + 90,
      0.2,
      tracked,
      undefined,
      split,
    )
    expect(ended.instantDeg).toBeNull()
    expect(ended.wakeFraction).toBeCloseTo(1, 12)
    expect(ended.flux).toBeGreaterThan(0)
  })
  it('keeps the instantaneous transfer exclusive and clips sweeps to each side', () => {
    const at = capture(split, transfer, instant)
    expect(at).toEqual(capture(daughters, transfer, instant))
    expect(at).toHaveLength(1)
    expect(at[0]![2]).toBe(0)
    expect(at[0]![5]).toBeUndefined()
    expect(at[0]![6]).toBeUndefined()
    const t = transfer + 0.25
    const old = capture(original, t, speed)
    const fresh = capture(daughters, t, speed)
    expect(capture(split, t, speed)).toEqual([...old, ...fresh])
    const direction = (f: FlightSolution, t: number) =>
      observer.direction(f.sampleMotion(t)!.position).enu
    expect(old[0]![6]).toEqual(direction(original, previousUtc(transfer)))
    expect(fresh.at(-1)![5]).toEqual(direction(daughters, transfer))
    expect(fresh[0]![6]).toEqual(direction(daughters, t))
    expect(old.at(-1)![5]).toEqual(direction(original, t - 1))
    for (const list of [old, fresh])
      for (let i = 1; i < list.length; i++) expect(list[i]![6]).toEqual(list[i - 1]![5])
  })
  it('resolves the sudden dust rise and its integrated color, independent of prior draws', () => {
    const dust = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('dust') }),
    )
    const material = compileMaterialEmission(dust, compileComposition(dust, ci), {
      lines: 0.5,
      evolution: true,
    })
    const read = (t: number) =>
      emissionReading(dust, observer, t, 0.2, material, undefined, observation)
    const at = read(dust.peakMs)
    // Independent 5 µs quadrature with finite wake normalization.
    expect(Math.abs(at.exposureWeight / 0.3378838 - 1)).toBeLessThan(0.001)
    expect(at.exposure).not.toEqual(at.received)
    read(dust.endMs)
    read(dust.peakMs - 100)
    expect(read(dust.peakMs)).toEqual(at)
  })
})

describe('Angular profiles and virtual tracking', () => {
  it('tracks the exact leading ray without erasing angular grain separation or altering light', () => {
    const erosion = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('erosion') }),
    )
    const t = epoch + 1018
    const fixed = appearanceReading(erosion, observer, t, 0.2, observation)
    const guide = appearanceReading(erosion, observer, t, 0.2, tracked)
    expect(guide.flux).toBe(fixed.flux)
    expect(guide.instantDeg).toBe(fixed.instantDeg)
    expect(guide.exposureDeg).toBeGreaterThan(0.04)
    expect(guide.exposureDeg).toBeLessThan(0.06)
    expect(fixed.exposureDeg).toBeGreaterThan(0.6)
    expect(guide.samples.reduce((sum, s) => sum + s.weight, 0)).toBe(guide.flux)
    const moving = appearanceReading(split, observer, split.peakMs, 0.2, speed)
    expect(moving.exposureDeg).toBeCloseTo(0.0124, 4)
    expect(moving.angularDegS).toBeCloseTo(14.223, 3)
    expect(moving.meanLagDeg).toBeGreaterThan(0)
    const compensated = appearanceReading(split, observer, split.peakMs, 0.2, tracked)
    expect(compensated.meanLagDeg).toBeCloseTo(0, 10)
    expect(compensated.exposureDeg).toBeCloseTo(0, 10)
    expect(appearanceReading(split, observer, t, 0.2, tracked, () => true)).toMatchObject({
      flux: 0,
      wakeFraction: null,
      instantDeg: null,
      exposureDeg: null,
      meanLagDeg: null,
      samples: [],
    })
  })
  it('applies tracking to the selected flight alone and evaluates obstacles at the true historical ray', () => {
    const utcMs = split.peakMs
    const appearance = { ...defaultAppearance, exposure: tracked }
    const center = enuToHorizontal(observer.direction(split.sampleMotion(utcMs)!.position).enu)
    const blocked = (d: typeof center) => d.altitudeDeg > center.altitudeDeg + 0.1
    const background = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, breakup))
    const frame = { observer, utcMs, flights: [background], appearance, blocked }
    const rays: Vec3[] = []
    integrateFrame({ ...frame, blocked: undefined }, (p) => rays.push(p), 0.2)
    expect(Math.max(...rays.map((p) => enuToHorizontal(p).altitudeDeg))).toBeGreaterThan(
      center.altitudeDeg + 1,
    )
    const backgroundRays: Vec3[] = []
    integrateFrame(frame, (p) => backgroundRays.push(p), 0.2)
    expect(
      backgroundRays.some((p) => enuToHorizontal(p).altitudeDeg > center.altitudeDeg + 0.01),
    ).toBe(true)
    expect(backgroundRays.every((p) => !blocked(enuToHorizontal(p)))).toBe(true)
    let visible = 0
    integrateFrame(
      { ...frame, selected: split },
      (p, h, w) => {
        expect(enuToHorizontal(p).altitudeDeg).toBeCloseTo(center.altitudeDeg, 8)
        visible += h + w
      },
      0.2,
    )
    const reference = visibleExposureWeight(split, observer, utcMs, 0.2, blocked, tracked)
    expect(visible).toBe(reference)
    expect(visible).toBeGreaterThan(0)
    expect(visible).toBeLessThan(
      visibleExposureWeight(split, observer, utcMs, 0.2, undefined, tracked),
    )
    expect(
      emissionReading(split, observer, utcMs, 0.2, light, blocked, tracked).exposureWeight,
    ).toBe(visible)
    expect(appearanceReading(split, observer, utcMs, 0.2, tracked, blocked).flux).toBe(visible)
  })
  it('matches empirical analytic and inspected histories and rejects the opposite horizon', () => {
    const raw = createFlight(entry)!
    const inspected = empiricalSolution(entry)!
    for (const e of [instant, speed, video, tracked]) {
      const signals = (flight: typeof raw | FlightSolution) => {
        const rays: Parameters<LightSample>[] = []
        integrateFlight(flight, observer, raw.peakMs, (...args) => rays.push(args), 0, undefined, e)
        return rays
      }
      expect(signals(inspected)).toEqual(signals(raw))
      const opposite = flightObserver({ latitudeDeg: -42, longitudeDeg: 91, elevationM: 0 })
      expect(appearanceReading(inspected, opposite, raw.peakMs, 0.2, e).flux).toBe(0)
    }
  })
})
