import { expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { flightObserver, receivedMagnitude } from '../simulation/flights/observer'
import { numericalSolution, solveTrace } from '../simulation/solutions'
import { defaultConditions } from '../simulation/visibility/environment'
import { flightModelState, flightSnapshot } from './flightSnapshot'
import { flightVisibility } from './flightVisibility'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(site, 150))[0]!
const thermal = numericalSolution(solveTrace(entry, 'thermal'))
const peak = {
  model: 'thermal',
  state: '',
  scope: 'Entire event',
  phase: 'Emission peak',
  elapsedMs: thermal.peakMs - epoch,
  sample: thermal.sample(thermal.peakMs)!,
  receivedMag: receivedMagnitude(
    flightObserver(site),
    thermal,
    thermal.peakMs,
    defaultConditions.extinction,
  ),
  visibility: null,
} as const

it('captures the guided Geminid at full precision, independently of panel size', () => {
  const rows = flightSnapshot(peak)[0]!
  expect(rows.title).toContain('Thermal · Entire event')
  expect(rows.summary).toContain('at its peak')
  expect(Object.fromEntries(rows.rows)).toEqual({
    Phase: 'Emission peak',
    'Time since entry': '1.178 s',
    Height: '79.32 km',
    'Air-relative speed': '34.450 km/s',
    'Emitted optical power': '1,480 W',
    'Received magnitude': '+0.37 mag',
  })
})

it('separates a future fragment from the reference field draw for the entire meteor', () => {
  const visibility = flightVisibility(1, {
    probability: 1,
    referenceProbability: 0.018131,
    inField: true,
    receivedMag: -1.78,
    seen: false,
  })
  const [cursor, whole] = flightSnapshot({
    ...peak,
    model: 'experiment',
    scope: 'Fragment 2',
    phase: 'Before release',
    sample: null,
    receivedMag: null,
    visibility,
  })
  expect(cursor?.title).toContain('Fragment 2')
  expect(cursor?.summary).toContain('not yet separated')
  expect(Object.fromEntries(cursor!.rows)).not.toHaveProperty('Received magnitude')
  expect(whole?.title).toBe('Whole-flight visibility')
  expect(whole?.rows).toEqual([
    ['Reference field chance', '1.81%'],
    ['Simulated outcome', 'Missed'],
    ['Watching best path', '100.00%'],
  ])
})

it('distinguishes blocked light from zero and preserves tiny nonzero measurements', () => {
  const obscured = flightSnapshot({ ...peak, phase: 'Occluded', receivedMag: Infinity })[0]!
  expect(Object.fromEntries(obscured.rows)).toMatchObject({
    'Emitted optical power': '1,480 W',
    'Received magnitude': 'Obscured',
  })
  const dark = flightSnapshot({
    ...peak,
    phase: 'Dark',
    sample: { ...peak.sample, opticalW: 0 },
    receivedMag: Infinity,
  })[0]!
  expect(Object.fromEntries(dark.rows)).toMatchObject({
    'Emitted optical power': '0 W',
    'Received magnitude': 'No light',
  })
  const faint = flightSnapshot({
    ...peak,
    sample: { ...peak.sample, opticalW: 2e-5 },
    receivedMag: 0,
  })[0]!
  expect(Object.fromEntries(faint.rows)).toMatchObject({
    'Emitted optical power': '2.000e-5 W',
    'Received magnitude': '0.00 mag',
  })
})

it('labels previous Thermal results and omits unavailable measurements on a cold retry', () => {
  const previous = {
    current: 'thermal',
    active: thermal,
    thermalPreview: 'Last Thermal result · GMN · uniform',
    activeError: undefined,
    pending: ['thermal'],
    empiricalDark: false,
  } satisfies Parameters<typeof flightModelState>[0]
  const state = flightModelState(previous)
  expect(state).toBe('Thermal calculation in progress. Last Thermal result · GMN · uniform.')
  const old = flightSnapshot({ ...peak, phase: 'Last result', state })
  expect(old[0]?.summary).toBe(state)
  expect(flightModelState({ ...previous, activeError: 'interrupted' })).toMatch(
    /failed.*Last Thermal result/,
  )
  const cold = flightSnapshot({
    ...peak,
    phase: 'Calculating',
    state: flightModelState({ ...previous, active: null, thermalPreview: '' }),
  })
  expect(cold[0]?.summary).toBe('Thermal calculation in progress.')
  expect(Object.fromEntries(cold[0]!.rows)).not.toHaveProperty('Height')
})
