import { describe, expect, it, vi } from 'vitest'
import {
  chooseReading,
  flightValue,
  recoveryValue,
  restoreReadings,
  summaryMetrics,
  summarySelection,
  targetStatus,
  trainValue,
  type SummaryKey,
} from './summaryReadings'

describe('independent scientific summaries', () => {
  it.each(['flight', 'train', 'recovery'] as const)(
    'allows each %s cell to be replaced or promoted without duplicate readings',
    (workspace) => {
      const state = summarySelection(workspace)
      const defaults = [...state.cells]
      expect(defaults).toHaveLength(workspace === 'recovery' ? 2 : 3)
      const options = Object.keys(summaryMetrics[workspace]) as SummaryKey[]
      for (const key of options)
        for (const [i, old] of defaults.entries()) {
          restoreReadings(state)
          const selected = defaults.indexOf(key)
          chooseReading(state, i, key)
          expect(state.cells[i]).toBe(key)
          if (selected !== -1) expect(state.cells[selected]).toBe(old)
          else expect(state.cells).not.toContain(old)
          expect(new Set(state.cells).size).toBe(defaults.length)
          const lead = state.cells[0]
          chooseReading(state, 0, key)
          expect(state.cells[0]).toBe(key)
          expect(state.cells[i]).toBe(lead)
        }
      expect(summarySelection(workspace).cells).toEqual(defaults)
      restoreReadings(state)
      expect(state.cells).toEqual(defaults)
    },
  )
  it('isolates defaults and ignores foreign measurements and stale cell indices', () => {
    const flight = summarySelection('flight')
    const train = summarySelection('train')
    const recovery = summarySelection('recovery')
    chooseReading(train, 0, 'drift')
    chooseReading(recovery, 0, 'loss')
    chooseReading(flight, 1, 'sodium')
    restoreReadings(flight)
    chooseReading(train, 2, 'mag')
    chooseReading(recovery, 2, 'exposure')
    expect(flight.cells).toEqual(['power', 'mag', 'height'])
    expect(train.cells).toEqual(['drift', 'src', 'rec'])
    expect(recovery.cells).toEqual(['loss', 'margin'])
  })
})

const meteor = { opticalW: 4161.5747, heightKm: 77.19961, speedKmS: 34.45007 }
const star = { inField: true, blocked: false, marginMag: -0.05191 }
const response = { deficitMag: 0.11617, exposureLuxS: 0.00701299 }
const train = {
  intrinsic: 0.19986553,
  flux: 0.02124555,
  centroid: { azimuthDeg: 120, altitudeDeg: 50 },
  displacementM: 1124.31,
  lengthKm: 10.779,
  sigmaM: 86.498,
}

describe('scientific cursor values', () => {
  it('samples the optional chemistry and surface diagnostics only on demand', () => {
    const sodium = vi.fn(() => 426.76),
      surface = vi.fn(() => 4.0235363e-6)
    expect(flightValue('power', meteor, -0.766, sodium, surface)).toBe('4,162 W')
    expect(flightValue('mag', meteor, -0.766, sodium, surface)).toBe('−0.77 mag')
    expect(flightValue('height', meteor, -0.766, sodium, surface)).toBe('77.2 km')
    expect(flightValue('speed', meteor, -0.766, sodium, surface)).toBe('34.45 km/s')
    expect(sodium).not.toHaveBeenCalled()
    expect(surface).not.toHaveBeenCalled()
    expect(flightValue('sodium', meteor, null, sodium, surface)).toBe('426.8')
    expect(flightValue('brightness', meteor, null, sodium, surface)).toBe('4.024 µlx')
    expect(sodium).toHaveBeenCalledOnce()
    expect(surface).toHaveBeenCalledOnce()
  })
  it('distinguishes a hidden source, dark flight and unavailable diagnostics', () => {
    const missing = () => undefined
    expect(flightValue('mag', meteor, Infinity, missing, missing)).toBe('Obscured')
    expect(flightValue('mag', { ...meteor, opticalW: 0 }, Infinity, missing, missing)).toBe(
      'No light',
    )
    expect(flightValue('power', null, null, missing, missing)).toBe('—')
    expect(flightValue('sodium', meteor, null, missing, missing)).toBe('—')
    expect(flightValue('brightness', meteor, null, missing, missing)).toBe('—')
    expect(flightValue('power', { ...meteor, opticalW: 11440000 }, null, missing, missing)).toBe(
      '11.44 MW',
    )
  })
  it('keeps emitted and received Train light separate and distinguishes still from unmeasurable drift', () => {
    const deposit = () => 110.73378
    expect(trainValue('src', train, deposit)).toBe('0.1999')
    expect(trainValue('rec', train, deposit)).toBe('0.02125')
    expect(trainValue('drift', train, deposit)).toBe('1,124 m')
    expect(trainValue('len', train, deposit)).toBe('10.78 km')
    expect(trainValue('width', train, deposit)).toBe('86.5 m')
    expect(trainValue('drift', { ...train, displacementM: 0 }, deposit)).toBe('0 m')
    const dark = { ...train, flux: 0, centroid: null }
    expect(trainValue('drift', dark, deposit)).toBe('—')
    expect(trainValue('rec', dark, deposit)).toBe('0')
    expect(trainValue('rec', null, deposit)).toBe('—')
    expect(trainValue('deposit', null, deposit)).toBe('110.7 mg')
  })
  it('separates gaze, obstruction and threshold from the selected observer’s sensitivity loss', () => {
    const cross = vi.fn(() => '+13.316 s')
    expect(targetStatus(star)).toBe('Below threshold')
    expect(targetStatus({ ...star, marginMag: 0 })).toBe('Meets threshold')
    expect(targetStatus({ ...star, inField: false })).toBe('Outside field')
    expect(targetStatus({ ...star, blocked: true })).toBe('Obscured')
    expect(targetStatus(undefined)).toBe('Unavailable')
    expect(recoveryValue('margin', star, response, cross)).toBe('−0.052 mag')
    expect(recoveryValue('margin', { ...star, blocked: true }, response, cross)).toBe('—')
    expect(recoveryValue('loss', star, response, cross)).toBe('0.116 mag')
    expect(recoveryValue('exposure', star, response, cross)).toBe('7,013 µlx·s')
    expect(recoveryValue('cross', star, null, cross)).toBe('—')
    expect(cross).not.toHaveBeenCalled()
    expect(recoveryValue('cross', star, response, cross)).toBe('+13.316 s')
    expect(cross).toHaveBeenCalledOnce()
  })
})
