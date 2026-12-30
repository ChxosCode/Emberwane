import { describe, expect, it, vi } from 'vitest'
import { clearHorizon, obstructionFor } from '../landscapes/obstruction'
import { createEntryLookup } from '../simulation/arrivals'
import { flightObserver } from '../simulation/flights/observer'
import { empiricalSolution } from '../simulation/solutions'
import { defaultConditions } from '../simulation/visibility/environment'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import { examples } from './examples'
import {
  relativeLight,
  replayCurve,
  replayMagnitude,
  replayNarrative,
  replayTiming,
} from './meteorReplay'

describe('Guided replay', () => {
  it.each([
    ['watch', 300, 0.8238611992430206, 'Phaethon'],
    ['watchPerseids', 452, -1.2376448866017393, 'Swift–Tuttle'],
  ] as const)(
    'uses the original %s pulse and the site light maximum',
    (visit, duration, mag, parent) => {
      const { shower, seed, target, observation } = examples[visit]
      const entry = createEntryLookup(seed, shower)({ ...target, populationId: 'stream' })!
      const flight = empiricalSolution(entry, shower)!
      const observer = flightObserver(observation.site)
      const env = environmentAtPeak(flight, observation.site, defaultConditions, shower)
      const peak = assessSolution(flight, observer, env, obstructionFor(clearHorizon))
      const read = vi.fn(
        replayMagnitude(flight, observer, clearHorizon, defaultConditions.extinction),
      )
      const curve = replayCurve(flight, peak, read)!
      expect(peak.receivedMag).toBeCloseTo(mag, 7)
      // A display sample between two search probes can be slightly brighter.
      expect(curve.peak).toBeCloseTo(mag, 4)
      expect(read).toHaveBeenCalledWith(peak.receivedMs)
      expect(curve.points).toMatch(/^0.00,100.00 .*1000.00,100.00$/)
      const time = replayTiming(flight, peak.receivedMs)
      expect(time.duration).toBe(duration)
      if (visit === 'watchPerseids') expect(time.cursor).toBe(344)
      expect(replayTiming(flight, entry.utcMs)).toMatchObject({
        before: true,
        cursor: 0,
        progress: 0,
      })
      expect(replayTiming(flight, flight.endMs)).toMatchObject({
        after: false,
        cursor: duration,
        progress: 1,
      })
      expect(replayTiming(flight, flight.endMs + 1)).toMatchObject({
        after: true,
        label: '1 ms after end',
        cursor: duration,
      })
      expect(replayNarrative(shower, flight, null, false, false)).toContain(parent)
      expect(replayNarrative(shower, flight, null, true, false)).toContain('hypothetical')
      expect(replayNarrative(shower, flight, null, false, true)).toContain('placed')
      const hidden = replayCurve(flight, null, () => Infinity)!
      expect(hidden.peak).toBe(Infinity)
      expect(hidden.points).not.toMatch(/NaN|Infinity/)
    },
  )
  it('normalizes linear light after site loss without underflow or a false peak for a dark flight', () => {
    expect(relativeLight(2512.5, 2510)).toBeCloseTo(0.1)
    expect(relativeLight(Infinity, Infinity)).toBe(0)
    expect(relativeLight(-5, -4)).toBe(1)
  })
})
