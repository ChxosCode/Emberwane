import { KM_PER_AU } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import { cometCatalog, type Apparition } from '../../../src/astronomy/comets/catalog'
import { observations } from './observations'
import { photometry } from '../../../src/astronomy/comets/photometry'
import { trajectoryAt } from '../../../src/astronomy/comets/trajectory'
import { magnitude } from '../../../src/astronomy/vector'
import { MS_PER_DAY } from '../../../src/astronomy/time'

function model(comet: Apparition, utcMs: number) {
  const track = trajectoryAt(comet, utcMs)!
  return photometry(
    comet.id,
    utcMs,
    track.heliocentricAu,
    magnitude(track.eciKm) / KM_PER_AU,
    track.phaseDeg,
  )
}

describe('Historical comet photometry', () => {
  it.each(cometCatalog)(
    '$name compares a published fit with separate visual estimates',
    (comet) => {
      const samples = observations.filter((s) => s.id === comet.id && s.role === 'check')
      expect(samples.length).toBeGreaterThan(12)
      const residuals = samples.map(({ utcMs, magnitude }) => {
        const prediction = model(comet, utcMs)
        expect(prediction.evidence).toBe('constrained')
        return prediction.magnitude - magnitude
      })
      const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
      const absolute = residuals.map(Math.abs)
      const mae = mean(absolute)
      console.log(comet.name, {
        count: samples.length,
        bias: mean(residuals),
        mae,
        max: Math.max(...absolute),
      })
      expect(mae).toBeLessThan(0.65)
      expect(Math.max(...absolute)).toBeLessThan(1.7)
    },
  )
  it.each(cometCatalog)(
    '$name stays finite through the full window and continuous near the regime transitions',
    (comet) => {
      let last = model(comet, comet.startUtcMs)
      let peak = last.magnitude
      for (let t = comet.startUtcMs; t < comet.untilUtcMs; t += MS_PER_DAY / 24) {
        const next = model(comet, t)
        expect(Math.abs(next.magnitude - last.magnitude)).toBeLessThan(0.1)
        expect(next.scatteringMag).toBeLessThanOrEqual(0)
        expect(next.scatteringMag).toBeGreaterThanOrEqual(-1)
        if (comet.id !== 'mcnaught') expect(next.scatteringMag).toBe(0)
        peak = Math.min(peak, next.magnitude)
        last = next
      }
      console.log(comet.name, { peak })
      expect(last.evidence).toBe('estimated')
      expect(last.magnitude).toBeGreaterThan(peak + 2)
    },
  )
  it('uses a single observer-distance correction, including during forward scattering', () => {
    const time = Date.parse('2007-01-14T00:00:00Z')
    const m = (distance: number, phase: number) =>
      photometry('mcnaught', time, 0.181, distance, phase)
    const peak = m(0.824, 149)
    expect(peak.scatteringMag).toBeLessThan(-0.95)
    expect(
      photometry('mcnaught', time + 2 * MS_PER_DAY, 0.181, 0.824, 149).scatteringMag,
    ).toBeCloseTo(0)
    expect(peak.magnitude).toBeCloseTo(m(0.824, 90).magnitude + peak.scatteringMag, 10)
    expect(m(1.648, 149).magnitude - peak.magnitude).toBeCloseTo(5 * Math.log10(2), 10)
    expect(peak).toEqual(m(0.824, 149))
  })
})

it('keeps production evidence intervals aligned with every five-day check boundary', () => {
  for (const a of cometCatalog) {
    const samples = observations.filter((s) => s.id === a.id)
    for (const sample of samples)
      for (const sign of [-1, 1])
        for (const offset of [-1, 0, 1]) {
          const utc = sample.utcMs + sign * 5 * MS_PER_DAY + offset
          const near = samples.some((s) => Math.abs(s.utcMs - utc) <= 5 * MS_PER_DAY)
          expect(photometry(a.id, utc, 1, 1, 80).evidence).toBe(near ? 'constrained' : 'estimated')
        }
  }
})
