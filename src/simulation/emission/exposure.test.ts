import { describe, expect, it } from 'vitest'
import { enuToEcef } from '../../astronomy/earth'
import { horizontalToEnu } from '../../astronomy/frames'
import { createArrivals, entryRegion } from '../arrivals'
import { integrateFrame, type FlightExposure } from '../flights/exposure'
import { createFlight } from '../flights/model'
import { flightObserver } from '../flights/observer'
import { breakupDefaults, componentSolution, type FlightBranch } from '../fragmentation'
import { scale } from '../physics/path'
import {
  empiricalSolution,
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
} from '../solutions'
import { extinctionMag, transmission } from '../visibility/atmosphere'
import { emissionReading, visibleExposureWeight } from './diagnostics'
import {
  compileEmission,
  emissionProfiles,
  redden,
  spectrumColor,
  spectrumY,
  type RGB,
} from './index'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
const split = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
const transfer = split.system!.branches[0]!.endMs
const fixed = compileEmission(emissionProfiles.geminid)
const evolving = compileEmission({ ...emissionProfiles.depleted, lines: 1, evolution: true })

function samples(frame: Omit<FlightExposure, 'observer'>, extinction = 0.2) {
  const result: { light: number[]; color: RGB | undefined }[] = []
  integrateFrame(
    { observer, ...frame },
    ({ x, y, z }, h, w, s, color) => {
      result.push({ light: [x, y, z, h, w, s], color })
    },
    extinction,
  )
  return result
}

function sameColor(actual: RGB | null | undefined, expected: RGB) {
  for (let i = 0; i < 3; i++) expect(actual?.[i]).toBeCloseTo(expected[i]!, 11)
}

describe('Historical spectral rendering', () => {
  it('preserves every scalar sample and replays compact and diagnostic histories identically', () => {
    const compact = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, breakup))
    const frame = { flights: [compact], utcMs: transfer + 10.375 }
    const reference = samples(frame)
    const rendered = samples({ ...frame, emission: evolving })
    expect(rendered.map((s) => s.light)).toEqual(reference.map((s) => s.light))
    expect(rendered.some((s) => s.color![0] < 0)).toBe(true)
    expect(samples({ ...frame, emission: evolving, selected: split })).toEqual(rendered)
    samples({ ...frame, emission: fixed, utcMs: split.endMs + 80 })
    samples({ ...frame, utcMs: start })
    expect(samples({ ...frame, emission: evolving })).toEqual(rendered)
  })

  it('resolves Classic, sky inheritance, and selected overrides without tinting unrelated IDs', () => {
    const flight = createFlight(entry)!
    const utcMs = flight.peakMs
    const other = { ...flight, entry: { ...entry, id: 'other' } }
    const frame = { flights: [flight, flight, other], selected: empiricalSolution(entry), utcMs }
    const classic = samples({ flights: [flight], utcMs })
    const spectral = samples({ flights: [flight], utcMs, emission: fixed })
    expect(spectral.length).toBeGreaterThan(0)
    expect(samples({ ...frame, selectedEmission: fixed })).toEqual([...spectral, ...classic])
    expect(samples({ ...frame, emission: fixed, selectedEmission: null })).toEqual([
      ...classic,
      ...spectral,
    ])
    expect(samples({ ...frame, emission: fixed })).toEqual([...spectral, ...spectral])
    expect(samples({ ...frame, flights: [], selectedEmission: fixed })).toEqual(spectral)
  })

  it('evaluates each interval at its own speed and extinction before the wake is integrated', () => {
    const component = componentSolution(split, split.system!.branches[1]!.id)!
    const utcMs = transfer + 99.75
    const rays = samples({ utcMs, flights: [], selected: component, emission: evolving }, 0.6)
    expect(rays).toHaveLength(100)
    for (const [index, age] of [
      [0, 0.5],
      [60, 60.5],
      [99, 99.375],
    ] as const) {
      const state = component.sample(utcMs - age)!
      const altitude = observer.measureSample(state).altitudeDeg
      const color = evolving.color(state.speedKmS, entry.relativeKmS)
      sameColor(rays[index]!.color, redden(color, extinctionMag(altitude, 0.6)))
    }
    expect(rays[60]!.light[3]).toBe(0)
    expect(rays[60]!.light[4]).toBeGreaterThan(0)
    expect(rays[0]!.color).not.toEqual(rays[99]!.color)
  })
})

describe('Inspector spectral readings', () => {
  it('keeps the former parent’s wake through its final historical sample', () => {
    const parent = componentSolution(split, split.system!.branches[0]!.id)!
    const fragments = componentSolution(split, split.system!.branches[1]!.id)!
    const read = (flight: typeof split, t: number) =>
      emissionReading(flight, observer, t, 0.2, evolving)
    const epoch = split.peakMs
    const old = read(parent, epoch)
    const fresh = read(fragments, epoch)
    const whole = read(split, epoch)
    expect(old).toMatchObject({ intrinsic: null, received: null, spectrum: null, lineShare: null })
    expect(old.exposure).not.toBeNull()
    expect(fresh.exposure).not.toEqual(old.exposure)
    expect(whole.intrinsic).toEqual(fresh.intrinsic)
    expect(whole.received).toEqual(fresh.received)
    expect(whole.spectrum).toEqual(fresh.spectrum)
    const weight = (flight: typeof split) => visibleExposureWeight(flight, observer, epoch, 0.2)
    expect(weight(split)).toBe(whole.exposureWeight)
    const fraction = weight(parent) / weight(split)
    expect(fraction).toBeCloseTo(0.928373, 6)
    expect(old.exposureWeight / whole.exposureWeight).toBeCloseTo(fraction, 12)
    expect(old.exposureWeight + fresh.exposureWeight).toBeCloseTo(whole.exposureWeight, 12)
    for (let i = 0; i < 3; i++)
      expect(whole.exposure![i]).toBeCloseTo(
        fraction * old.exposure![i]! + (1 - fraction) * fresh.exposure![i]!,
        11,
      )
    expect(read(parent, transfer + 179.75).exposure).not.toBeNull()
    expect(read(parent, transfer + 180).exposure).toBeNull()
    expect(read(fragments, transfer).exposure).toBeNull()
  })

  it('weights concurrent spectra by light and applies each distance, air mass and terrain mask once', () => {
    // The second representative already includes its 40 identical grains.
    function source(
      altitudeDeg: number,
      range: number,
      speed: number,
      intensity: number,
    ): FlightBranch {
      const position = enuToEcef(
        scale(horizontalToEnu({ altitudeDeg, azimuthDeg: 90 }), range),
        site,
      )
      return {
        ...split.system!.branches[1]!,
        multiplicity: 40,
        sampleMotion: () => ({ velocity: { x: speed, y: 0, z: 0 }, position, intensity }),
      }
    }
    const branches = [source(60, 100, 30, 1), source(15, 200, 10, 4)]
    const event = { ...split, system: { ...split.system!, branches } }
    const utcMs = transfer + 45
    const all = emissionReading(event, observer, utcMs, 0.2, evolving)
    const one = emissionReading(event, observer, utcMs, 0.2, evolving, (d) => d.altitudeDeg < 20)
    const masked = emissionReading(event, observer, utcMs, 0.2, evolving, () => true)
    const a = evolving.color(30, entry.relativeKmS),
      b = evolving.color(10, entry.relativeKmS)
    const ka = extinctionMag(60, 0.2),
      kb = extinctionMag(15, 0.2)
    const frac = transmission(ka) / (transmission(ka) + transmission(kb))
    expect(masked).toEqual({ ...all, received: null, exposure: null, exposureWeight: 0 })
    expect(visibleExposureWeight(event, observer, utcMs, 0.2, (d) => d.altitudeDeg < 20)).toBe(
      one.exposureWeight,
    )
    expect(one.intrinsic).toEqual(all.intrinsic)
    sameColor(one.received, redden(a, ka))
    sameColor(one.exposure, redden(a, ka))
    sameColor(all.exposure, all.received!)
    for (let i = 0; i < 3; i++) {
      expect(all.intrinsic![i]).toBeCloseTo((a[i]! + 4 * b[i]!) / 5, 12)
      expect(all.received![i]).toBeCloseTo(
        redden(a, ka)[i]! * frac + redden(b, kb)[i]! * (1 - frac),
        11,
      )
    }
    expect(all.lineShare).toBeCloseTo((30 ** 2 + 4 * 10 ** 2) / (5 * entry.relativeKmS ** 2), 12)
    expect(spectrumY(all.spectrum!)).toBeCloseTo(1, 11)
    sameColor(spectrumColor(all.spectrum!), all.intrinsic!)
  })

  it('reports no colors for zero efficiency, retaining intrinsic light only for hidden emitters', () => {
    const dark = numericalSolution(
      solveTrace(entry, 'experiment', {
        densityKgM3: 2000,
        heatMJkg: 6,
        efficiencyPercent: 0,
        speedKmS: 35,
        massMg: 100,
      }),
    )
    expect(emissionReading(dark, observer, transfer, 0.2, fixed)).toEqual({
      intrinsic: null,
      received: null,
      exposure: null,
      exposureWeight: 0,
      spectrum: null,
      lineShare: null,
    })
    const opposite = flightObserver({ latitudeDeg: -42, longitudeDeg: 91, elevationM: 0 })
    const hidden = emissionReading(split, opposite, split.peakMs, 0.2, fixed)
    expect(hidden.intrinsic).not.toBeNull()
    expect(hidden.received).toBeNull()
    expect(hidden.exposure).toBeNull()
  })
})
