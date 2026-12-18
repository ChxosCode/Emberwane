import { describe, expect, it } from 'vitest'
import { geminidShower, perseidShower, prepareShower } from '../simulation/showers'
import { numericalOnlyShower, testShower } from '../simulation/showers/fixture'
import { cardQuantity, modelInfo } from './flightModelInfo'

describe('Scientific labels for models and their shared comparison', () => {
  it.each([geminidShower, perseidShower])(
    'distinguishes calibration, predictions and edited trials for $name',
    (shower) => {
      expect(modelInfo(shower, 'empirical').confidence).toBe('Calibrated')
      expect(modelInfo(shower, 'classical').confidence).toBe('Experimental')
      expect(modelInfo(shower, 'thermal').description).toContain('Experimental')
      expect(modelInfo(shower, 'experiment').description).toContain('Hypothetical')
    },
  )

  it('uses the actual shower and entry population, including explicit unsupported models', () => {
    const mixed = prepareShower({
      ...testShower,
      calibrationVersion: 6,
      defaults: { ...testShower.defaults, model: 'thermal' },
      populations: testShower.populations.map((p) =>
        p.id === 'slow' ? { ...p, models: { empirical: null } } : p,
      ),
    })
    expect(modelInfo(mixed, 'empirical').reason).toContain('slow')
    expect(modelInfo(mixed, 'empirical', mixed.primaryPopulationId)).toMatchObject({
      confidence: 'Synthetic',
      reason: null,
    })
    expect(modelInfo(mixed, 'empirical', 'slow').confidence).toBe('Unavailable')
    expect(modelInfo(numericalOnlyShower, 'empirical').description).toContain(
      'No empirical calibration',
    )
  })

  it('only uses the common emitted-power comparison while a specialized graph is visible', () => {
    const ordinary = cardQuantity('mass', null, null)
    expect(ordinary).toEqual({ metric: 'mass', fallback: false, label: 'Remaining mass at cursor' })
    const power = { metric: 'power', fallback: true, label: 'Emitted power at cursor' }
    expect(cardQuantity('mass', { metric: 'normalLux' }, null)).toEqual(power)
    expect(cardQuantity('mass', { metric: 'surfaceTotal' }, null)).toEqual(power)
    expect(cardQuantity('mass', null, { metric: 'solid' })).toEqual(power)
    expect(cardQuantity('mass', null, null)).toEqual(ordinary)
    expect(cardQuantity('power', null, null).fallback).toBe(false)
  })
})
