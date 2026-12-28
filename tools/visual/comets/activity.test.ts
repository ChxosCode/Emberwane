import { describe, expect, it } from 'vitest'
import { KM_PER_AU } from 'astronomy-engine'
import { cometCatalog, type CometId } from '../../../src/astronomy/comets/catalog'
import { activityAt } from '../../../src/astronomy/comets/activity'
import { DEG } from '../../../src/astronomy/frames'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { comaProfile, tailLight } from './evolution'
import { studyTimes } from './bridge'

const at = (id: CometId, day: string) => activityAt(id, Date.parse(day + 'T12:00Z'))!

describe('Evolving appearances', () => {
  it.each(cometCatalog)(
    '$name is continuous, bounded and reproducible across its entire track',
    (a) => {
      expect(activityAt(a.id, a.startUtcMs - 1)).toBeNull()
      expect(activityAt(a.id, a.untilUtcMs)).toBeNull()
      expect(activityAt(a.id, NaN)).toBeNull()
      const first = activityAt(a.id, a.startUtcMs)!
      let previous = first
      for (let t = a.startUtcMs; t < a.untilUtcMs; t += MS_PER_DAY / 24) {
        const p = activityAt(a.id, t)!
        if (!(
          p.dustActivity >= 0 &&
          p.dustActivity <= 1 &&
          p.gasActivity >= 0 &&
          p.gasActivity <= 1 &&
          p.dustLengthDeg > 0 &&
          p.plasmaLengthDeg > 0 &&
          p.condensation >= 0 &&
          p.condensation <= 9 &&
          p.comaDiameterDeg > 0 &&
          p.comaFlux > 0 &&
          Object.values(p).every((v) => typeof v !== 'number' || Number.isFinite(v))
        ))
          throw Error('Invalid appearance at ' + new Date(t).toISOString())
        if (
          Math.abs(p.dustLengthDeg - previous.dustLengthDeg) > 0.25 ||
          Math.abs(p.gasActivity - previous.gasActivity) > 0.015 ||
          Math.abs(p.comaDiameterDeg - previous.comaDiameterDeg) > 0.002
        )
          throw Error('Unexpected hourly jump at ' + new Date(t).toISOString())
        previous = p
      }
      const t = a.closestUtcMs + 1876.125
      const p = activityAt(a.id, t)!
      activityAt(a.id, a.untilUtcMs - 1)
      expect(activityAt(a.id, a.startUtcMs)).toEqual(first)
      expect(activityAt(a.id, t)).toEqual(p)
      expect(2 * KM_PER_AU * p.deltaAu * Math.tan((DEG * p.comaDiameterDeg) / 2)).toBeCloseTo(
        p.comaDiameterKm,
        6,
      )
    },
  )
  it.each(cometCatalog)(
    '$name distributes the integrated signal independently of diameter and resolution',
    (a) => {
      // Numerically integrate the radial Gaussian kernels on the sky plane,
      // including the pixel variance. Angular harmonics have zero ring mean.
      for (const t of [a.startUtcMs, a.perihelionUtcMs, a.untilUtcMs - 1]) {
        const p = activityAt(a.id, t)!
        for (const width of [0.5, 1, 2]) {
          const { sigma, weights } = comaProfile({
            ...p,
            comaDiameterDeg: p.comaDiameterDeg * width,
          })
          expect(weights.every((w) => w > 0)).toBe(true)
          for (const pixel of [0.002, 0.041, 0.1]) {
            let integral = 0
            for (const [j, s] of sigma.entries()) {
              const v = s * s + 0.29 * pixel * pixel
              const dr = (7 * Math.sqrt(v)) / 800
              for (let i = 0; i < 800; i++) {
                const r = (i + 0.5) * dr
                integral += (p.comaFlux * weights[j]! * Math.exp((-0.5 * r * r) / v) * r * dr) / v
              }
            }
            expect(integral / p.comaFlux).toBeCloseTo(1, 4)
          }
        }
        expect(p.comaFlux).toBeCloseTo(10 ** (-0.4 * p.magnitude), 10)
      }
    },
  )
  it('retains the different timing of the two Hale-Bopp tails', () => {
    const early = at('hale-bopp', '1997-03-15'),
      late = at('hale-bopp', '1997-04-07')
    expect(early.gasActivity).toBeGreaterThan(late.gasActivity)
    expect(early.dustLengthDeg).toBeLessThan(late.dustLengthDeg)
    expect(60 * late.comaDiameterDeg).toBeGreaterThan(20)
    expect(tailLight(early).plasma).toBe(tailLight({ ...early, dustLengthDeg: 1.99 }).plasma)
  })
  it('preserves a faint NEOWISE in late September despite a large physical coma', () => {
    const peak = at('neowise', '2020-07-15'),
      late = at('neowise', '2020-09-29')
    expect(peak.comaDiameterDeg * 60).toBeCloseTo(12, 0)
    expect(late.comaDiameterDeg * 60).toBeCloseTo(3.5, 0)
    expect(late.comaFlux / peak.comaFlux).toBeLessThan(0.003)
    expect(late.dustLengthDeg).toBeLessThan(0.5)
    expect(late.condensation).toBeLessThan(3)
  })
  it('lets McNaught’s dust outlast the photometric surge while the coma expands', () => {
    const surge = at('mcnaught', '2007-01-14'),
      fan = at('mcnaught', '2007-02-06'),
      end = at('mcnaught', '2007-03-20')
    expect(surge.scatteringMag).toBeLessThan(0)
    expect(fan.scatteringMag).toBeCloseTo(0)
    expect(fan.comaFlux).toBeLessThan(surge.comaFlux / 100)
    expect(fan.dustLengthDeg).toBeGreaterThan(25)
    expect(end.comaDiameterDeg * 60).toBeCloseTo(7, 0)
    expect(end.condensation).toBeLessThan(fan.condensation)
  })
  it('separates one held sample from the simulation cursor', () => {
    expect(studyTimes(7, null)).toEqual({ sky: 7, appearance: 7 })
    expect(studyTimes(8, { kind: 'sky', utcMs: 3.125 })).toEqual({ sky: 3.125, appearance: 8 })
    expect(studyTimes(9, { kind: 'appearance', utcMs: 1 })).toEqual({ sky: 9, appearance: 1 })
  })
})
