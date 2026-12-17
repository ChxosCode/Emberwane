import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { compileComposition, compositionProfiles, type CompositionSettings } from '../composition'
import { integrateFrame } from '../flights/exposure'
import { flightObserver } from '../flights/observer'
import { breakupDefaults } from '../fragmentation'
import {
  componentSolution,
  motionSolution,
  numericalSolution,
  previousUtc,
  solveMotion,
  solveTrace,
  type FlightSolution,
} from '../solutions'
import { compileMaterialEmission, type MaterialEmission } from './composition'
import { emissionReading } from './diagnostics'
import {
  compileEmission,
  emissionProfiles,
  firstNm,
  neutralColor,
  spectrumColor,
  spectrumY,
  type RGB,
} from './index'
import { background } from './spectrum'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(site)
const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
const intact = numericalSolution(solveTrace(entry, 'thermal'))
const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
const split = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
const { ci } = compositionProfiles
const early = { fractions: ci.fractions, preferences: { ...ci.preferences, sodium: 4 } }
const controls = { lines: 0.5, evolution: false }
const zero = { sodium: 0, magnesium: 0, iron: 0 }
function lighting(f: FlightSolution, settings: CompositionSettings = ci, control = controls) {
  return compileMaterialEmission(f, compileComposition(f, settings), control)
}
function near(actual: RGB, expected: RGB) {
  for (let i = 0; i < 3; i++) expect(actual[i]).toBeCloseTo(expected[i]!, 11)
}
function consistent(model: MaterialEmission, f: FlightSolution, t: number) {
  const reading = model.spectrumAt(t)!
  const w = f.sample(t)!.opticalW
  const signals = model.signals(t)
  expect(spectrumY(reading.spectrum)).toBeCloseTo(1, 12)
  expect(Math.min(...reading.spectrum)).toBeGreaterThanOrEqual(0)
  near(spectrumColor(reading.spectrum), model.colorAt(t))
  const area = (lo: number, hi: number) => {
    let sum = 0
    for (let i = lo - firstNm; i <= hi - firstNm; i++)
      sum += reading.spectrum[i]! - (1 - reading.lineShare) * background[i]!
    return sum * w
  }
  expect(area(589, 590)).toBeCloseTo(signals.sodium, 9)
  expect(area(518, 519)).toBeCloseTo(signals.magnesium, 9)
  expect(area(526, 545)).toBeCloseTo(signals.iron, 9)
}

describe('Material-driven spectra', () => {
  it('recovers the fixed survey ratios with uniform CI release while suppressing drag-only lines', () => {
    const model = lighting(intact)
    const heating = start + 800
    expect(intact.sample(heating)!.opticalW).toBeGreaterThan(10)
    expect(model.spectrumAt(heating)!.lineShare).toBeLessThan(0.0001)
    for (const t of [heating, start + 1000, intact.peakMs]) {
      const s = intact.sample(t)!
      const share = (0.5 * ((s.massLossMgS! * s.speedKmS ** 2) / 2)) / (s.dissipationKW! * 1000)
      const signals = model.signals(t)
      expect(signals.sodium / signals.magnesium).toBeCloseTo(0.24, 12)
      expect(signals.iron / signals.magnesium).toBeCloseTo(0.29, 12)
      expect(model.spectrumAt(t)!.lineShare).toBeCloseTo(share, 12)
      const reference = compileEmission({ ...emissionProfiles.geminid, lines: share })
      near(model.colorAt(t), reference.color(s.speedKmS, entry.relativeKmS))
      consistent(model, intact, t)
    }
  })

  it('works without Mg, emits only from tracked vapor and handles a zero line limit', () => {
    const t = intact.peakMs
    const single = (sodium: number) =>
      lighting(intact, { ...ci, fractions: { ...zero, sodium, other: 1 - sodium } })
    for (const model of [single(0), lighting(intact, ci, { ...controls, lines: 0 })]) {
      expect(model.signals(t)).toEqual(zero)
      expect(model.spectrumAt(t)!.spectrum).toEqual(background)
      expect(model.colorAt(t)).toEqual(neutralColor)
    }
    expect(single(1e-9).spectrumAt(t)!.lineShare).toBeLessThan(1e-6)
    const rich = single(1)
    expect(rich.signals(t).sodium).toBeGreaterThan(0)
    expect(rich.signals(t)).toMatchObject({ magnesium: 0, iron: 0 })
    expect(rich.spectrumAt(t)!.lineShare).toBeCloseTo(0.5, 12)
    consistent(rich, intact, t)
  })

  it('preserves depletion across a transfer and weights the eight pieces only once', () => {
    const model = lighting(split, early)
    const [parent, children] = split.system!.branches
    const t = parent!.endMs
    const a = model.signals(previousUtc(t)),
      b = model.signals(t)
    expect(a.sodium / a.magnesium).toBeCloseTo(0.137, 4)
    expect(b.sodium / a.sodium).toBeCloseTo(2, 4)
    expect(b.magnesium / a.magnesium).toBeCloseTo(2, 4)
    expect(model.signals(t, parent!.id)).toEqual(zero)
    expect(model.signals(t, children!.id)).toEqual(b)
    expect(model.signals(start + 1200).sodium / model.signals(start + 1200).magnesium).toBeLessThan(
      0.02,
    )
    expect(model.signals(start - 1)).toEqual(zero)
    expect(model.signals(t, 'absent')).toEqual(zero)
    expect(model.spectrumAt(t, parent!.id)).toBeNull()
    consistent(model, split, t)
  })

  it('evaluates each historical color at its own emission time, including a retired parent', () => {
    const model = lighting(split, early)
    const compact = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, breakup))
    const [parent, children] = split.system!.branches
    const transfer = parent!.endMs
    const frame = (utcMs: number, selectedEmission?: MaterialEmission) => {
      const out: { color?: RGB | undefined; scalar: number[] }[] = []
      integrateFrame(
        { observer, flights: [compact], selected: split, selectedEmission, utcMs },
        (p, h, w, s, color) => out.push({ scalar: [p.x, p.y, p.z, h, w, s], color }),
      )
      return out
    }
    const at = transfer + 10.25
    const original = frame(at)
    const colored = frame(at, model)
    expect(colored.map((s) => s.scalar)).toEqual(original.map((s) => s.scalar))
    const old = colored[0]!.color!
    near(old, model.colorAt(transfer - 0.375, parent!.id))
    expect(old).not.toEqual(model.colorAt(at))
    near(colored.at(-1)!.color!, model.colorAt(transfer + 0.125, children!.id))
    frame(transfer - 20, model)
    expect(frame(at, model)).toEqual(colored)
    const before = componentSolution(split, parent!.id)!
    const reading = emissionReading(before, observer, at, 0, model)
    expect(reading.intrinsic).toBeNull()
    expect(reading.exposure).not.toBeNull()
    expect(emissionReading(before, observer, transfer + 180, 0, model).exposure).toBeNull()
    // A sub-ms slice whose midpoint rounds to the excluded parent endpoint.
    near(
      frame(transfer + 1 - (transfer - previousUtc(transfer)), model)[0]!.color!,
      model.colorAt(previousUtc(transfer), parent!.id),
    )
  })

  it('adds simultaneous grain signals and matches the same component in the diagnostics', () => {
    const flight = numericalSolution(
      solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('combined') }),
    )
    const model = lighting(flight, early, { lines: 1, evolution: true })
    const t = flight.peakMs
    const tracks = flight.system!.branches.filter((b) => b.sampleMotion(t)?.intensity)
    expect(tracks.length).toBeGreaterThan(1)
    const total = model.signals(t)
    for (const k of ['sodium', 'magnesium', 'iron'] as const)
      expect(tracks.reduce((sum, b) => sum + model.signals(t, b.id)[k], 0)).toBeCloseTo(total[k], 9)
    near(emissionReading(flight, observer, t, 0, model).intrinsic!, model.colorAt(t))
    for (const b of tracks) {
      const component = componentSolution(flight, b.id)!
      near(emissionReading(component, observer, t, 0, model).intrinsic!, model.colorAt(t, b.id))
    }
    consistent(model, flight, t)
  })

  it('fades relative to the edited trial speed and keeps zero-efficiency trials dark', () => {
    const trial = (efficiencyPercent: number) =>
      numericalSolution(
        solveTrace(entry, 'experiment', {
          massMg: 100,
          speedKmS: 50,
          heatMJkg: 6,
          densityKgM3: 2000,
          efficiencyPercent,
        }),
      )
    const bright = trial(1)
    const t = bright.peakMs
    const faded = lighting(bright, early, { ...controls, evolution: true })
    const ratio = bright.sample(t)!.speedKmS / 50
    expect(faded.signals(t).sodium / lighting(bright, early).signals(t).sodium).toBeCloseTo(
      ratio ** 2,
      11,
    )
    const dark = trial(0)
    const unlit = lighting(dark, early)
    expect(dark.sample(t)!.massLossMgS).toBeGreaterThan(0)
    expect(unlit.signals(t)).toEqual(zero)
    expect(unlit.spectrumAt(t)).toBeNull()
    expect(emissionReading(dark, observer, t, 0.2, unlit)).toMatchObject({
      intrinsic: null,
      exposure: null,
      received: null,
    })
    expect(() =>
      compileMaterialEmission(bright, compileComposition(dark, early), controls),
    ).toThrow(RangeError)
    expect(() => lighting(bright, ci, { ...controls, lines: NaN })).toThrow(RangeError)
  })
})
