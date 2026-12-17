import { describe, expect, it } from 'vitest'
import { DEG, horizontalToEnu } from '../../astronomy/frames'
import { observeAt } from '../../astronomy/observation'
import { neutralColor } from '../emission'
import { defaultFlash, sampleFlash, type SurfaceBeam } from '../illumination'
import { flights, observer, site, small } from '../illumination/examples'
import {
  componentSolution,
  numericalSolution,
  previousUtc,
  solveTrace,
  type FlightSolution,
} from '../solutions'
import { defaultConditions, environment } from '../visibility/environment'
import { compilePerception } from './history'
import { recoveryModel } from './recovery'
import { createStimulus, veilingLuminance } from './stimulus'
import { defaultPerception, type PerceptionSettings } from './types'

const sky = observeAt({ site, epochUtcMs: flights.trial.peakMs }, 0)
const env = environment(sky)
function face(f: FlightSolution): PerceptionSettings {
  return {
    ...defaultPerception,
    gaze: sampleFlash(f, f.peakMs, observer, defaultFlash, 0.2).direction!,
  }
}
const { trial, reference, dust, combined } = flights
const looking = face(trial)
const dark = numericalSolution(
  solveTrace(small, 'experiment', { ...trial.experiment!, efficiencyPercent: 0 }),
)
function run(f: FlightSolution, settings = face(f)) {
  return compilePerception(f, observer, env, defaultFlash, settings)
}

describe('Fixed gaze and disability glare', () => {
  it('weights each visible beam by eye-plane incidence and bounded angular distance', () => {
    const axis = horizontalToEnu({ azimuthDeg: 0, altitudeDeg: 0 })
    const ray = (degrees: number): SurfaceBeam => ({
      direction: horizontalToEnu({ azimuthDeg: degrees, altitudeDeg: 0 }),
      normalLux: 0.001,
      blocked: false,
      color: neutralColor,
    })
    const veil = (angle: number) => veilingLuminance([ray(angle)], axis)
    expect(veil(0)).toBeCloseTo(0.01, 12)
    expect(veil(0.5)).toBeCloseTo(0.01 * Math.cos(0.5 * DEG), 12)
    expect(veil(5)).toBeCloseTo((0.01 * Math.cos(5 * DEG)) / 25, 12)
    expect(veil(27.5)).toBeCloseTo((0.005 * Math.cos(27.5 * DEG)) / 27.5 ** 2, 12)
    expect(veil(30)).toBe(0)
    expect(veil(180)).toBe(0)
    expect(veilingLuminance([ray(5), ray(20), { ...ray(1), blocked: true }], axis)).toBe(
      veil(5) + veil(20),
    )
  })
  it('separates physical exposure, contrast and memory on a near-threshold ray', () => {
    const target = { ...looking, gaze: { azimuthDeg: 356.064, altitudeDeg: 33.795 } }
    const a = run(trial, target).sample(trial.peakMs)
    const b = run(trial, { ...target, glare: false }).sample(trial.peakMs)
    const c = run(trial, { ...target, strength: 0 }).sample(trial.peakMs)
    expect(a.separationDeg).toBeCloseTo(5.045, 2)
    expect(a.baselineLimitMag).toBeCloseTo(6.184, 2)
    expect(a.contrastLimitMag).toBeCloseTo(4.908, 2)
    expect(b.contrastLimitMag).toBeCloseTo(5.251, 2)
    expect(b.glareCdM2).toBe(0)
    expect(a.deficitMag).toBe(b.deficitMag)
    expect(a.exposureLuxS).toBe(b.exposureLuxS)
    expect(c.deficitMag).toBe(0)
    expect(c.effectiveLimitMag).toBe(a.contrastLimitMag)
    expect(c.exposureLuxS).toBe(a.exposureLuxS)
  })
  it('preserves indirect illumination for a source behind the gaze or obscured by terrain', () => {
    const opposite = {
      ...looking,
      gaze: { ...looking.gaze, azimuthDeg: looking.gaze.azimuthDeg + 180 },
    }
    const toward = run(trial)
    const away = run(trial, opposite)
    const hidden = compilePerception(trial, observer, env, defaultFlash, looking, () => true)
    const b = away.sample(trial.peakMs)
    expect(b.separationDeg).toBeCloseTo(112.44, 2)
    expect(b.directLux).toBe(0)
    expect(b.glareCdM2).toBe(0)
    expect(b.scatteredLux).toBeGreaterThan(0)
    expect(b.scatterCdM2).toBeGreaterThan(0)
    const a = toward.sample(trial.peakMs),
      c = hidden.sample(trial.peakMs)
    expect(c.scatterCdM2).toBe(0)
    expect(c.glareCdM2).toBe(0)
    expect(c.scatteredLux).toBe(a.scatteredLux)
    expect(c.accumulatedDirectLuxS).toBe(0)
    expect(toward.sample(trial.endMs).exposureLuxS * 1e6).toBeCloseTo(7013, 0)
    expect(away.sample(trial.endMs).exposureLuxS * 1e6).toBeCloseTo(221.8, 1)
    expect(away.peakDeficitMag).toBeLessThan(0.05)
    expect(away.recoveredMs).toBeNull()
  })
  it('uses the local background for contrast and the projected hemisphere for memory', () => {
    const urban = environment(sky, { ...defaultConditions, skyMag: 17 })
    const a = run(trial).sample(trial.peakMs)
    const b = compilePerception(trial, observer, urban, defaultFlash, looking).sample(trial.peakMs)
    expect(b.ambientLux).toBeGreaterThan(a.ambientLux)
    expect(b.baselineLimitMag).toBeLessThan(a.baselineLimitMag)
    expect(b.directLux).toBe(a.directLux)
    expect(b.scatteredLux).toBe(a.scatteredLux)
    expect(b.deficitMag).toBeLessThan(a.deficitMag)
    const vacuum = environment(sky, { ...defaultConditions, extinction: 0 })
    const v = compilePerception(trial, observer, vacuum, defaultFlash, looking).sample(trial.peakMs)
    expect(v.directLux).toBeGreaterThan(a.directLux)
    expect(v.scatteredLux).toBe(0)
    expect(v.scatterCdM2).toBe(0)
  })
})

describe('Recovery history', () => {
  it('solves a constant exposure exactly, composes arbitrary intervals and remains bounded', () => {
    const model = recoveryModel(looking, 0.001)
    const a = model.advance(model.initial, 1, 0.02, 0.013)
    expect(a.fastMag).toBeCloseTo((4.25 / 2) * (1 - Math.exp(-2)), 12)
    expect(a.slowMag).toBeCloseTo(((0.75 * 15) / 16) * (1 - Math.exp(-16 / 15)), 12)
    expect(a.accumulatedDirectLuxS).toBe(0.02)
    expect(a.accumulatedSkyLuxS).toBe(0.013)
    const b = model.advance(model.advance(model.initial, 0.2, 0.02, 0.013), 0.8, 0.02, 0.013)
    expect(b.fastMag).toBeCloseTo(a.fastMag, 13)
    expect(b.slowMag).toBeCloseTo(a.slowMag, 13)
    const saturated = model.advance(a, 100, 1e12)
    expect(saturated.fastMag + saturated.slowMag).toBeLessThanOrEqual(5)
  })
  it('recovers from the specified state without counting the pre-roll or adding dark-event energy', () => {
    const h = run(dark, looking)
    expect(h.peakDeficitMag).toBe(0)
    expect(h.recoveredMs).toBeNull()
    expect(h.sample(dark.peakMs).effectiveLimitMag).toBe(h.sample(h.startMs).baselineLimitMag)
    for (const slowShare of [0, 0.25, 1]) {
      const history = run(dark, { ...looking, initialMag: 2, slowShare })
      const before = history.startMs - 19_200
      expect(history.sample(before)).toMatchObject({
        utcMs: before,
        deficitMag: 2,
        exposureLuxS: 0,
      })
      expect(history.peakDeficitMs).toBe(history.startMs)
      const q = history.sample(history.startMs + 2000)
      expect(q.exposureLuxS).toBe(0)
      expect(q.fastMag).toBeCloseTo(2 * (1 - slowShare) * Math.exp(-2), 10)
      expect(q.slowMag).toBeCloseTo(2 * slowShare * Math.exp(-2 / 15), 10)
      expect(q.deficitMag).toBeCloseTo(q.baselineLimitMag - q.effectiveLimitMag, 10)
    }
  })
  it('resolves distinct peak times and the residual threshold analytically after flight', () => {
    const h = run(trial)
    expect(h.peakExposureMs).toBeGreaterThan(trial.peakMs)
    expect(h.peakDeficitMs).toBeGreaterThan(h.peakExposureMs)
    expect(h.sample(h.peakDeficitMs).deficitMag).toBe(h.peakDeficitMag)
    for (const t of h.times) expect(h.sample(t).deficitMag).toBeLessThanOrEqual(h.peakDeficitMag)
    const q = h.sample(h.recoveredMs!)
    expect(q.utcMs).toBe(h.recoveredMs)
    expect(q.deficitMag).toBeLessThanOrEqual(0.05)
    expect(h.sample(previousUtc(h.recoveredMs!)).deficitMag).toBeGreaterThan(0.05)
    expect(q.exposureLuxS).toBe(h.sample(h.endMs).exposureLuxS)
    expect(q.glareCdM2).toBe(0)
    expect(q.scatterCdM2).toBe(0)
    expect(q.effectiveLimitMag).toBeGreaterThan(h.sample(h.endMs).effectiveLimitMag)
    expect(run(reference).recoveredMs).toBeNull()
  })
  it('replays identical samples after large time jumps, alternate gain, and different query rates', () => {
    const h = run(combined)
    const alt = compilePerception(
      combined,
      observer,
      env,
      { ...defaultFlash, mode: 'inspect', gain: 10000 },
      { ...face(combined), mode: 'diagnostic' },
    )
    const targets = [
      h.startMs - 1,
      h.peakExposureMs,
      combined.peakMs + 0.252,
      h.peakDeficitMs,
      h.endMs,
      h.endMs + 1e5,
    ]
    const before = targets.map(h.sample)
    for (const fps of [24, 60, 144]) {
      for (let t = h.startMs; t < h.endMs; t += 1000 / fps) h.sample(t)
      for (let i = targets.length - 1; i >= 0; i--) {
        expect(h.sample(targets[i]!)).toEqual(before[i])
        expect(alt.sample(targets[i]!)).toEqual(before[i])
      }
    }
    for (const b of combined.system!.branches) {
      expect(h.times).toContain(b.startMs)
      expect(h.times).toContain(b.peakMs)
      expect(h.times).toContain(b.endMs)
    }
  })
  it('agrees with independent fine midpoint doses and Euler integration through fragmentation', () => {
    for (const f of [reference, trial, dust, combined]) {
      const settings = face(f),
        history = run(f)
      const stim = createStimulus(f, observer, env, defaultFlash, settings)
      let direct = 0,
        sky = 0,
        fast = 0,
        slow = 0
      for (let t = history.startMs; t < history.endMs;) {
        const next = Math.min(t + 0.2, history.endMs)
        const dt = (next - t) / 1000
        const v = stim.at(t + (next - t) / 2)
        direct += v.directLux * dt
        sky += v.scatteredLux * dt
        const u = (v.directLux + v.scatteredLux) / (33 * stim.ambientLux)
        fast += dt * (u * (4.25 - fast) - fast)
        slow += dt * (u * (0.75 - slow) - slow / 15)
        t = next
      }
      const end = history.sample(history.endMs)
      expect(Math.abs(end.accumulatedDirectLuxS / direct - 1)).toBeLessThan(0.001)
      expect(Math.abs(end.accumulatedSkyLuxS / sky - 1)).toBeLessThan(0.001)
      expect(Math.abs(end.deficitMag / (fast + slow) - 1)).toBeLessThan(0.001)
    }
  })
  it('rejects component histories, unphysical parameters and invalid times', () => {
    const branch = componentSolution(dust, dust.system!.branches[1]!.id)!
    expect(() => run(branch, looking)).toThrow(/whole Thermal/)
    expect(() => run(trial, { ...looking, fastS: 0 })).toThrow()
    expect(() => run(trial, { ...looking, initialMag: 6 })).toThrow()
    expect(() => run(trial, { ...looking, slowShare: 1.1 })).toThrow()
    expect(() => run(trial, { ...looking, gaze: { ...looking.gaze, altitudeDeg: -0.1 } })).toThrow()
    expect(() => run(trial).sample(NaN)).toThrow()
  })
})
