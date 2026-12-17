import { describe, expect, it } from 'vitest'
import { enuToEcef } from '../astronomy/earth'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { breakupDefaults } from '../simulation/fragmentation/settings'
import { flightObserver, receivedMagnitude } from '../simulation/flights/observer'
import {
  componentSolution,
  motionSolution,
  numericalSolution,
  previousUtc,
  solveMotion,
  solveTrace,
} from '../simulation/solutions'
import { defaultConditions } from '../simulation/visibility/environment'
import { assessSolution, environmentAtPeak } from '../simulation/visibility/sightings'
import { fitTrajectory, solutionPath, viewedFlights } from './inspectionView'
import { metricValue, plotSeries } from './plot'
import { projectGuide } from './flights'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const observer = flightObserver(site)
const open = { width: 1, height: 1, alpha: new Uint8Array([0]) }
const blocked = { ...open, alpha: new Uint8Array([255]) }
const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
const split = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
const compact = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, breakup))
const transfer = epoch + 1150
const sky = environmentAtPeak(split, site, defaultConditions)

describe('Fragmentation interaction', () => {
  it('plots both sides of the split without smearing the spike across columns', () => {
    const series = plotSeries(split, 'power', epoch, split.endMs, 11, observer, 0.2, open)
    const value = (utc: number) => series.points.find((p) => p.utcMs === utc)?.value
    expect(value(transfer)).toBeCloseTo(2 * value(previousUtc(transfer))!, 1)
    expect(value(split.peakMs)).toBeCloseTo(split.light.peak!.opticalW, 3)
    const state = split.sample(transfer)!
    expect(metricValue('pressure', state, observer, 0.2, open)).toBeCloseTo(21.1, 1)
    expect(metricValue('received', state, observer, 0.2, open)).toBeCloseTo(
      receivedMagnitude(observer, compact, transfer, 0.2),
      9,
    )
    // The panorama ends below this bright event. Place the component
    // (but not the event's representative point) on the covered ridge.
    const low = {
      ...state,
      components: state.components!.map((x) => ({
        ...x,
        position: enuToEcef({ x: 0, y: 100, z: 10 }, site),
      })),
    }
    expect(metricValue('received', low, observer, 0.2, blocked)).toBeNull()
    expect(metricValue('vaporized', state, observer, 0.2, open)! + state.massMg!).toBeCloseTo(
      entry.massMg,
      9,
    )
    expect(metricValue('separation', state, observer, 0.2, open)).toBe(0)
  })
  it('frames the selected branch rather than assuming every track starts at entry', () => {
    const branches = split.system!.branches
    const parent = componentSolution(split, branches[0]!.id)!
    const child = componentSolution(split, branches[1]!.id)!
    expect(assessSolution(parent, observer, sky).probability).toBeGreaterThan(0)
    expect(fitTrajectory([parent], observer, 1)).not.toBeNull()
    expect(fitTrajectory([child], observer, 1)).not.toBeNull()
    const full = solutionPath(split, observer, (d) => ({ x: d.azimuthDeg, y: d.altitudeDeg }), open)
    const individual = solutionPath(
      child,
      observer,
      (d) => ({ x: d.azimuthDeg, y: d.altitudeDeg }),
      open,
    )
    const skyGuide = projectGuide(
      compact,
      observer,
      (d) => ({ x: d.azimuthDeg, y: d.altitudeDeg }),
      false,
    )
    expect(individual.begin).not.toEqual(full.begin)
    expect(individual.end).toEqual(full.end)
    expect(full.end).toEqual(skyGuide.end)
    const risen = {
      ...parent,
      sampleMotion: (t: number) => ({
        intensity: 1,
        position: enuToEcef({ x: 0, y: 100, z: t === epoch ? -20 : 10 }, site),
        velocity: entry.velocityEcefKmS,
      }),
    }
    expect(fitTrajectory([risen], observer, 1)).not.toBeNull()
  })
  it('recalls the aperture peak as a single root and respects the projected view', () => {
    const hits = viewedFlights(
      [compact],
      observer,
      () => ({ x: 50, y: 50 }),
      open,
      sky,
      compact.peakMs + 3,
    )
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((hit) => hit.flight.entry.id === entry.id)).toBe(true)
    expect(viewedFlights([compact], observer, () => null, open, sky, compact.peakMs)).toHaveLength(
      0,
    )
    const low = {
      ...compact,
      system: {
        ...compact.system!,
        branches: compact.system!.branches.map((b) => ({
          ...b,
          sampleMotion(t: number) {
            const state = b.sampleMotion(t)
            return state && { ...state, position: enuToEcef({ x: 0, y: 100, z: 10 }, site) }
          },
        })),
      },
    }
    expect(
      viewedFlights([low], observer, () => ({ x: 0, y: 0 }), blocked, sky, compact.peakMs),
    ).toHaveLength(0)
  })
})
