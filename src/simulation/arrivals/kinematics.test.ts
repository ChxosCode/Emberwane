import { describe, expect, it } from 'vitest'
import { DEG, eciToEquatorial } from '../../astronomy/frames'
import { dot, magnitude } from '../../astronomy/vector'
import {
  geminidKinematics as gem,
  meanStream,
  sampleStream,
  validateKinematics,
} from './kinematics'
import { randomStream } from './sampling'

describe('Geminid stream', () => {
  const mean = meanStream(gem, 262.2)

  // Moorhead et al. Table 1 transformed independently with Rotation_ECL_EQJ.
  it.each([
    [261.2, 112.64428, 32.50455, 33.793],
    [262.2, 113.66856, 32.26083, 33.881],
    [263.2, 114.68847, 32.01132, 33.969],
  ])('evaluates solar-relative radiant and speed drift at %f°', (lon, ra, dec, speed) => {
    const stream = meanStream(gem, lon)
    const eq = eciToEquatorial(stream.radiant)
    expect(eq.raDeg).toBeCloseTo(ra, 4)
    expect(eq.decDeg).toBeCloseTo(dec, 4)
    expect(stream.geocentricKmS).toBeCloseTo(speed, 10)
  })

  it('supports other showers straddling the longitude wrap', () => {
    const custom = { ...gem, referenceLongitudeDeg: 359.5 }
    const stream = meanStream(custom, 0.5)
    expect(stream.geocentricKmS).toBeCloseTo(33.969, 10)
    expect(dot(stream.radiant, meanStream(custom, 360.5).radiant)).toBeCloseTo(1, 12)
  })

  it('keeps velocity and angular draws independent', () => {
    const draw = (angle: number, speed: number) =>
      sampleStream(gem, mean, randomStream(angle), randomStream(speed))
    const trial = draw(1, 2)
    expect(draw(1, 2)).toEqual(trial)
    expect(draw(1, 3).radiant).toEqual(trial.radiant)
    expect(draw(4, 2).geocentricKmS).toEqual(trial.geocentricKmS)
    expect(draw(4, 3).geocentricKmS).not.toEqual(trial.geocentricKmS)
    expect(draw(4, 3).radiant).not.toEqual(trial.radiant)
  })

  it('matches the nominal offset distribution and speed scale over seeded samples', () => {
    const n = 50000
    const angle = randomStream('offset')
    const speed = randomStream('speed')
    let core = 0,
      tail = 0,
      sum = 0,
      variance = 0,
      maxAngle = 0,
      maxSpeedDelta = 0
    for (let i = 0; i < n; i++) {
      const sample = sampleStream(gem, mean, angle, speed)
      const delta = sample.geocentricKmS - mean.geocentricKmS
      sum += delta
      variance += delta * delta
      maxSpeedDelta = Math.max(maxSpeedDelta, Math.abs(delta))
      maxAngle = Math.max(maxAngle, sample.offsetDeg)
      if (sample.offsetDeg <= 0.38) core++
      if (sample.offsetDeg > 1) tail++
    }
    expect(Math.abs(core / n - 0.506)).toBeLessThan(0.01)
    expect(Math.abs(tail / n - 0.0594)).toBeLessThan(0.006)
    expect(Math.abs(sum / n)).toBeLessThan(0.01)
    expect(Math.abs(Math.sqrt(variance / n) - 0.47)).toBeLessThan(0.01)
    expect(maxSpeedDelta).toBeLessThanOrEqual(4 * 0.47)
    expect(maxAngle).toBeLessThanOrEqual(3)
  })

  it('rotates the source by the sampled angle, including polar and parallel streams', () => {
    const small = { ...gem, maxOffsetDeg: 0.01 }
    for (const radiant of [mean.radiant, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }]) {
      const trial = sampleStream(
        small,
        { ...mean, radiant },
        randomStream('dir'),
        randomStream('v'),
      )
      expect(magnitude(trial.radiant)).toBeCloseTo(1, 13)
      expect(trial.offsetDeg).toBeGreaterThan(0)
      expect(trial.offsetDeg).toBeLessThan(small.maxOffsetDeg)
      expect(Math.acos(dot(radiant, trial.radiant)) / DEG).toBeCloseTo(trial.offsetDeg, 7)
    }
    const parallel = { ...gem, maxOffsetDeg: 0, speedSigmaKmS: 0 }
    expect(sampleStream(parallel, mean, randomStream('dir'), randomStream('v'))).toEqual({
      ...mean,
      offsetDeg: 0,
    })
  })

  it('rejects invalid dispersions, speed bounds, coordinates and drift', () => {
    validateKinematics(gem)
    for (const bad of [
      { haloWeight: 1.01 },
      { coreScaleDeg: -1 },
      { maxOffsetDeg: 90 },
      { latitudeDrift: NaN },
      { latitudeDeg: 91 },
      { speedSigmaKmS: 10 },
    ]) {
      expect(() => validateKinematics({ ...gem, ...bad })).toThrow(RangeError)
    }
    expect(() => meanStream(gem, Infinity)).toThrow(RangeError)
    expect(() => meanStream({ ...gem, speedDriftKmSPerDeg: -100 }, 263.2)).toThrow(RangeError)
  })
})
