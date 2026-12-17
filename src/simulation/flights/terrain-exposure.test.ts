import { describe, expect, it } from 'vitest'
import { enuToHorizontal } from '../../astronomy/frames'
import { maskFixture } from '../../landscapes/maskFixture'
import { obstructionFor, terrainFromAlpha } from '../../landscapes/obstruction'
import { band } from '../../landscapes/projection'
import { defaultAppearance, exposurePresets, type AppearanceSettings } from '../appearance'
import { appearanceReading } from '../appearance/diagnostics'
import { createArrivals, entryRegion } from '../arrivals'
import { compileEmission, emissionProfiles } from '../emission'
import { emissionReading, visibleExposureWeight } from '../emission/diagnostics'
import { breakupDefaults } from '../fragmentation/settings'
import { componentSolution, empiricalSolution, numericalSolution, solveTrace } from '../solutions'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { integrateFrame, LIGHT_HISTORY_MS, type FlightExposure } from './exposure'
import { flightObserver } from './observer'
import { createFlightQuery } from './region'

// V07, the southern Geminid near the valley's 180° join. Isolate the
// physical ID before considering the terrain or a probabilistic sighting.
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const utcMs = Date.UTC(2026, 11, 14, 8, 3, 48, 871)
const flights = createFlightQuery(site, 837294)(utcMs - LIGHT_HISTORY_MS, utcMs).filter(
  (f) => f.entry.massMg >= 0.2,
)
const flight = flights.find((f) => f.entry.id === 'GEM.1.v1.837294.stream.2z03km.2.7.1')!
const selected = empiricalSolution(flight.entry)!
const base = { flights: [flight], observer, utcMs }
const prairie = obstructionFor(maskFixture('open-prairie'))
const valley = obstructionFor(maskFixture('mountain-valley'))
const originalValley = obstructionFor(maskFixture('valley-v1'))
const extinction = 0.2
const tracked = {
  ...defaultAppearance,
  exposure: { ...defaultAppearance.exposure, tracking: true },
}

function measure(frame: FlightExposure) {
  let head = 0,
    wake = 0,
    samples = 0,
    leaks = 0
  integrateFrame(
    frame,
    (enu, h, w, _source, _color, _start, _end, physical = enu) => {
      samples++
      if (frame.blocked?.(enuToHorizontal(physical))) leaks++
      head += h
      wake += w
    },
    extinction,
  )
  return { head, wake, samples, leaks }
}

const dark = { head: 0, wake: 0, samples: 0, leaks: 0 }
const atAge = (ms: number) => observer.measure(flight, utcMs - ms)
const video = { ...defaultAppearance, exposure: exposurePresets.video }

// A single ~0.002° row centered on a physical direction, with either an
// opening in a solid canopy or the inverse (one thin opaque branch).
function narrowRow(altitudeDeg: number, opening = true) {
  const row = Math.floor(altitudeDeg / 0.002)
  const height = row + 1000
  const top = (altitudeDeg * height) / (row + 0.5)
  const alpha = new Uint8Array(height).fill(opening ? 255 : 0)
  alpha[height - 1 - row] = opening ? 0 : 255
  return obstructionFor(terrainFromAlpha(1, height, alpha, band(-10, top)))
}

// Independent time integral of the transmitted ray. The original fixed
// grid uses an unnormalized exponential, the configurable shutter normalizes
// the finite wake. All age units are simulation milliseconds.
function dense(
  blocked: ReturnType<typeof obstructionFor>,
  appearance: AppearanceSettings | undefined,
  durationMs: number,
  stepMs: number,
  reading = atAge,
) {
  const { shutterMs, wake, taper, decayMs } = appearance?.exposure ?? exposurePresets.observation
  const normalization = appearance ? -Math.expm1(-LIGHT_HISTORY_MS / decayMs) : 1
  let head = 0,
    tail = 0
  for (let age = stepMs / 2; age < durationMs; age += stepMs) {
    const ray = reading(age)
    if (blocked(ray)) continue
    const energy = ray.received * transmission(extinctionMag(ray.altitudeDeg, extinction)) * stepMs
    if (age < shutterMs)
      head += (energy * (1 - wake) * (taper ? 2 * (1 - age / shutterMs) : 1)) / shutterMs
    tail += (energy * wake * Math.exp(-age / decayMs)) / (decayMs * normalization)
  }
  return { head, wake: tail }
}

describe('Direct light through terrain', () => {
  const modes: [string, FlightExposure][] = [
    ['legacy', base],
    ['Reference', { ...base, appearance: { ...defaultAppearance, optics: 'reference' } }],
    ['Refined', { ...base, appearance: defaultAppearance }],
    [
      'instant',
      { ...base, appearance: { ...defaultAppearance, exposure: exposurePresets.instant } },
    ],
    ['selected replacement', { ...base, selected, appearance: defaultAppearance }],
    ['selected alone', { ...base, flights: [], selected, appearance: defaultAppearance }],
    ['tracked selection', { ...base, selected, appearance: tracked }],
  ]
  it.each(modes)('blocks V07 in the valley and preserves prairie light for %s', (_, frame) => {
    const unmasked = measure(frame)
    expect(unmasked.head).toBeGreaterThan(0)
    expect(measure({ ...frame, blocked: valley })).toEqual(dark)
    expect(measure({ ...frame, blocked: originalValley })).toEqual(dark)
    const open = measure({ ...frame, blocked: prairie })
    expect(open.head).toBeCloseTo(unmasked.head, 12)
    expect(open.wake).toBeCloseTo(unmasked.wake, 12)
    expect(open.leaks).toBe(0)
  })

  it('matches the no-event control while tracking a different visible flight', () => {
    const other = flights.find((f) => f.entry.id === 'GEM.1.v1.837294.stream.2z03km.6.11.2')!
    const frame = {
      observer,
      utcMs,
      blocked: valley,
      appearance: tracked,
      selected: empiricalSolution(other.entry)!,
    }
    const control = measure({ ...frame, flights: flights.filter((f) => f !== flight) })
    expect(control.head).toBeGreaterThan(0)
    expect(control.leaks).toBe(0)
    expect(measure({ ...frame, flights })).toEqual(control)
  })

  it('finds a sub-millisecond opening between blocked endpoints and a blocked midpoint', () => {
    // Center one clear row on age 0.25 ms. V07 descends through its
    // ~0.002° aperture in ~0.38 ms, entirely within the youngest 1 ms.
    const blocked = narrowRow(atAge(0.25).altitudeDeg)
    const branch = narrowRow(atAge(0.25).altitudeDeg, false)
    expect([0, 0.25, 0.5, 1, LIGHT_HISTORY_MS].map((age) => blocked(atAge(age)))).toEqual([
      true,
      false,
      true,
      true,
      true,
    ])
    for (const appearance of [undefined, video, defaultAppearance, tracked]) {
      const expected = dense(blocked, appearance, 1, 1 / 1024)
      const actual = measure({ ...base, appearance, blocked, selected })
      expect(expected.head).toBeGreaterThan(0)
      expect(actual.leaks).toBe(0)
      // Two fine reference steps span about 0.5% of this opening.
      expect(Math.abs(actual.head / expected.head - 1)).toBeLessThan(0.006)
      if (expected.wake) expect(Math.abs(actual.wake / expected.wake - 1)).toBeLessThan(0.006)
      else expect(actual.wake).toBe(0)
      // The inverse mask hides the same interval inside an otherwise open
      // sweep. Endpoints and midpoint are all clear in this case.
      const clear = measure({ ...base, appearance })
      const partial = measure({ ...base, appearance, blocked: branch })
      expect(Math.abs((clear.head - partial.head) / expected.head - 1)).toBeLessThan(0.006)
      expect(actual.head + actual.wake).toBeCloseTo(
        visibleExposureWeight(selected, observer, utcMs, extinction, blocked, appearance?.exposure),
        10,
      )
    }
  })

  it('resolves a brief opening inside a newborn fragment’s first millisecond', () => {
    const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
    const entry = createArrivals(837294).between(t, t + 1, entryRegion(site, 150))[0]!
    const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
    const split = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
    const [original, group] = split.system!.branches
    const daughters = componentSolution(split, group!.id)!
    const time = original!.endMs + 0.75
    const reading = (age: number) => observer.measureSolution(split, time - age)!
    const blocked = narrowRow(reading(0.6).altitudeDeg)
    expect([0, 0.375, 0.6, 0.75, 1].map((age) => blocked(reading(age)))).toEqual([
      true,
      true,
      false,
      true,
      true,
    ])
    const expected = dense(blocked, video, 1, 1 / 2048, reading)
    const frame = { observer, flights: [], utcMs: time, blocked, appearance: video }
    const result = measure({ ...frame, selected: split })
    expect(result).toEqual(measure({ ...frame, selected: daughters }))
    expect(result.leaks).toBe(0)
    expect(expected.head).toBeGreaterThan(0)
    expect(Math.abs(result.head / expected.head - 1)).toBeLessThan(0.006)
  })

  it('keeps the spectrum and profile on the same open history as the renderer', () => {
    const blocked = narrowRow(atAge(0.25).altitudeDeg)
    const emission = compileEmission(emissionProfiles.geminid)
    for (const appearance of [defaultAppearance, tracked]) {
      const { exposure } = appearance
      const frame = { ...base, appearance, selected, blocked }
      const rendered = measure({ ...frame, emission })
      expect(rendered).toEqual(measure(frame))
      const profile = appearanceReading(selected, observer, utcMs, extinction, exposure, blocked)
      const colors = emissionReading(
        selected,
        observer,
        utcMs,
        extinction,
        emission,
        blocked,
        exposure,
      )
      expect(colors.intrinsic).not.toBeNull()
      expect(colors.received).toBeNull()
      expect(colors.exposure).not.toBeNull()
      expect(colors.exposureWeight).toBeCloseTo(rendered.head + rendered.wake, 12)
      expect(profile.flux).toBe(colors.exposureWeight)
      expect(profile.instantDeg).toBeNull()
    }
  })

  it('retains older visible wake after the head goes behind a ridge, even when tracked', () => {
    const ridge = band(-10, atAge(60.25).altitudeDeg)
    const blocked = obstructionFor(terrainFromAlpha(1, 1, Uint8Array.of(255), ridge))
    expect(blocked(atAge(0))).toBe(true)
    expect(blocked(atAge(61))).toBe(false)
    expect(measure({ ...base, appearance: video, blocked })).toEqual(dark)
    const expected = dense(blocked, defaultAppearance, LIGHT_HISTORY_MS, 1 / 64)
    expect(expected.wake).toBeGreaterThan(0)
    for (const appearance of [defaultAppearance, tracked]) {
      const actual = measure({ ...base, selected, appearance, blocked })
      expect(actual).toMatchObject({ head: 0, leaks: 0 })
      expect(Math.abs(actual.wake / expected.wake - 1)).toBeLessThan(0.001)
    }
  })
})
