import { describe, expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../arrivals'
import { compileMaterialEmission } from '../emission/composition'
import { breakupDefaults } from '../fragmentation'
import { numericalSolution, solveTrace, type FlightSolution } from '../solutions'
import { compileComposition, compositionProfiles } from './index'
import { compositionTiming } from './study'

const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const intact = numericalSolution(solveTrace(entry, 'thermal'))
const split = numericalSolution(
  solveTrace(entry, 'thermal', undefined, {
    breakup: { ...breakupDefaults('split'), trigger: 'time', threshold: 1.15 },
  }),
)
const ci = compositionProfiles.ci
function models(solution: FlightSolution, sodium = 1) {
  const composition = compileComposition(solution, {
    ...ci,
    preferences: { ...ci.preferences, sodium },
  })
  const light = compileMaterialEmission(solution, composition, { lines: 0.5, evolution: false })
  return { composition, light }
}

describe('Element half times', () => {
  it('separates the cumulative mass threshold from the intrinsic line integral', () => {
    const { composition, light } = models(intact)
    const { release, light: signal, integrated } = compositionTiming(intact, composition, light)
    expect(release.sodium!.utcMs).toBeCloseTo(release.magnesium!.utcMs, 2)
    expect(signal.sodium!.utcMs).toBeCloseTo(signal.magnesium!.utcMs, 2)
    expect(signal.iron!.utcMs).toBeCloseTo(signal.magnesium!.utcMs, 2)
    expect(integrated.sodium / integrated.magnesium).toBeCloseTo(0.24, 10)
    expect(integrated.iron / integrated.magnesium).toBeCloseTo(0.29, 10)
    expect(composition.sample(release.sodium!.utcMs)!.releasedMg.sodium).toBeCloseTo(
      composition.budget.vaporizedMg.sodium / 2,
      5,
    )
    expect(release.sodium!.utcMs).not.toBe(signal.sodium!.utcMs)
    expect(signal.iron!.heightKm).toBe(intact.sample(signal.iron!.utcMs)!.heightKm)
  })
  it('preserves differential timing through a sudden transfer and samples only local gas on a selected track', () => {
    const { composition, light } = models(split, 4)
    const t = compositionTiming(split, composition, light)
    expect(t.release.sodium!.utcMs - epoch).toBeCloseTo(1027.682, 2)
    expect(t.release.magnesium!.utcMs - epoch).toBeCloseTo(1153.731, 2)
    expect(t.release.sodium!.heightKm! - t.release.magnesium!.heightKm!).toBeCloseTo(4.308, 2)
    const [parent, group] = composition.branches
    const p = compositionTiming(split, composition, light, parent!.id)
    const g = compositionTiming(split, composition, light, group!.id)
    for (const study of [p.release, p.light])
      expect(study.magnesium!.utcMs).toBeLessThan(parent!.endMs)
    for (const study of [g.release, g.light])
      expect(study.magnesium!.utcMs).toBeGreaterThan(group!.startMs)
    expect(parent!.sample(p.release.magnesium!.utcMs)!.releasedMg.magnesium).toBeCloseTo(
      parent!.vaporizedMg.magnesium / 2,
      4,
    )
    expect(p.integrated.sodium + g.integrated.sodium).toBeCloseTo(t.integrated.sodium, 9)
    expect(compositionTiming(split, composition, light, '')).toEqual(t)
  })
  it('resolves a dust flare, withholding an aggregate height for simultaneous emitters', () => {
    const dust = numericalSolution(
      solveTrace(entry, 'thermal', undefined, {
        breakup: { ...breakupDefaults('dust'), fraction: 1 },
      }),
    )
    const { composition, light } = models(dust, 4)
    const event = compositionTiming(dust, composition, light)
    const fine = compositionTiming(dust, composition, light, undefined, 0.125)
    expect(event.light.sodium!.heightKm).toBeNull()
    expect(Math.abs(event.light.sodium!.utcMs - fine.light.sodium!.utcMs)).toBeLessThan(0.2)
    const grain = composition.branches.find((b) => b.kind === 'grain')!
    const selected = compositionTiming(dust, composition, light, grain.id)
    expect(selected.light.sodium!.heightKm).toBeGreaterThan(0)
  })
  it('keeps absent metal, zero light and invalid scopes distinct', () => {
    const composition = compileComposition(intact, {
      ...ci,
      fractions: { sodium: 0, magnesium: 0, iron: 1, other: 0 },
    })
    const light = compileMaterialEmission(intact, composition, { lines: 0, evolution: true })
    const t = compositionTiming(intact, composition, light)
    expect(t.release.sodium).toBeNull()
    expect(t.release.magnesium).toBeNull()
    expect(t.release.iron).not.toBeNull()
    expect(t.light).toEqual({ sodium: null, magnesium: null, iron: null })
    expect(() => compositionTiming(intact, composition, light, 'missing')).toThrow(RangeError)
    expect(() => compositionTiming(split, composition, light)).toThrow(RangeError)
    expect(() => compositionTiming(intact, composition, models(intact, 4).light)).toThrow(
      RangeError,
    )
    expect(() => compositionTiming(intact, composition, light, undefined, 0)).toThrow(RangeError)
  })
})
