import { describe, expect, it } from 'vitest'
import { observeAt } from '../astronomy/observation'
import { environment } from '../simulation/visibility/environment'
import { componentSolution, empiricalSolution } from '../simulation/solutions'
import { compileComposition, compositionProfiles } from '../simulation/composition'
import { compileMaterialEmission } from '../simulation/emission/composition'
import { defaultFlash } from '../simulation/illumination'
import { flights, observer, site, small } from '../simulation/illumination/examples'
import { createFlashGraph } from './flashPlot'
import {
  flightInterpretation,
  flightReadings,
  recoveryInterpretation,
  recoveryReadings,
  selectedFirst,
} from './chartReadings'

const empirical = empiricalSolution(small)!
const thermal = flights.reference
const terrain = { width: 1, height: 1, alpha: Uint8Array.of(0) }
const series: Parameters<typeof flightReadings>[0] = {
  active: 'thermal',
  componentLabel: '',
  total: null,
  visible: [empirical, thermal],
  flash: null,
  elements: null,
  hidden: new Set(),
  metric: 'power',
  observer,
  optics: environment(observeAt({ site, epochUtcMs: small.utcMs }, 0)),
  terrain,
}

describe('Accessible chart values', () => {
  it('reports unsupported, ended and zero samples distinctly at a common UTC', () => {
    const temperature = flightReadings({ ...series, metric: 'temperature' }, empirical.peakMs)
    expect(temperature.map((r) => r.label)).toEqual(['Unavailable', '1,601 K'])
    const peak = flightReadings(series, thermal.peakMs)
    expect(peak.map((r) => r.label)).toEqual(['Ended', '1,480 W'])
    expect(flightReadings(series, small.utcMs)[0]?.label).toBe('0 W')
    expect(flightReadings({ ...series, metric: 'received' }, small.utcMs)[0]?.label).toBe(
      'No light',
    )
  })

  it('identifies isolated branches separately from their whole event', () => {
    const total = flights.combined
    const first = total.system!.branches[1]!
    const branch = componentSolution(total, first.id)!
    const context = { ...series, visible: [branch], total, componentLabel: 'Fragment 1' }
    const [before, whole] = flightReadings(context, first.startMs - 1)
    expect(before?.name).toContain('Fragment 1')
    expect(before?.label).toBe('Before release')
    expect(flightInterpretation([before!, whole!], 'power', context)).toContain('not been released')
    expect(whole?.name).toBe('Event total')
    expect(whole?.value).toBe(total.sample(first.startMs - 1)?.opticalW)
  })

  it('excludes hidden metals and keeps an undefined ratio distinct from zero', () => {
    const inventory = compileComposition(thermal, {
      fractions: { sodium: 0.01, magnesium: 0, iron: 0.1, other: 0.89 },
      preferences: compositionProfiles.ci.preferences,
    })
    const light = compileMaterialEmission(thermal, inventory, { lines: 0.5, evolution: false })
    const context = { ...series, hidden: new Set(['iron'] as const) }
    const graph = { solution: thermal, inventory, light, branchId: '' }
    const ratios = flightReadings(
      { ...context, elements: { ...graph, metric: 'ratios' } },
      thermal.peakMs,
    )
    expect(ratios.map((r) => [r.name, r.label])).toEqual([['Na/Mg', 'No Mg signal']])
    const solid = flightReadings(
      { ...context, elements: { ...graph, metric: 'solid' } },
      thermal.peakMs,
    )
    expect(solid[1]?.label).toBe('0 mg')
  })

  it('distinguishes a masked sky probe from a time outside the physical event', () => {
    const blocked = createFlashGraph(
      thermal,
      observer,
      { ...terrain, alpha: Uint8Array.of(255) },
      defaultFlash,
      0.2,
      180,
      'scattered',
      { azimuthDeg: 0, altitudeDeg: 1 },
    )
    expect(flightReadings({ ...series, flash: blocked }, thermal.peakMs)[0]?.label).toBe(
      'Blocked by terrain',
    )
    const flash = createFlashGraph(
      thermal,
      observer,
      terrain,
      defaultFlash,
      0.2,
      180,
      'normalLux',
      null,
    )
    expect(flightReadings({ ...series, flash }, thermal.peakMs)[0]?.value).toBe(
      flash.value(thermal.peakMs),
    )
    expect(flightReadings({ ...series, flash }, thermal.endMs + 1)[0]?.label).toBe('Outside flight')
  })

  it('keeps the signed recovery margin, small residuals and masked targets meaningful', () => {
    expect(recoveryReadings('margin', [-0.05199, 0.0641, 0.0641]).map((r) => r.label)).toEqual([
      '−0.052 mag',
      '+0.064 mag',
      '+0.064 mag',
    ])
    expect(recoveryReadings('margin', []).map((r) => r.label)).toEqual([
      'Blocked',
      'Blocked',
      'Blocked',
    ])
    expect(recoveryReadings('loss', [0.00002, 0, 0.00002])[0]?.label).toBe('2.000e-5 mag')
  })

  it('prioritizes the active model and compares only current, available readings of the same scope', () => {
    const cursor = thermal.peakMs
    const values = flightReadings(series, cursor)
    const shown = selectedFirst(values, 'thermal')
    expect(values[0]?.name).toBe('Empirical')
    expect(shown[0]?.name).toBe('Thermal')
    expect(flightInterpretation(shown, 'power', series)).toBe(
      'Thermal predicts light emission at this instant.',
    )
    const simulated = [
      shown[0]!,
      { ...shown[0]!, model: 'classical' as const, name: 'Classical', value: 609, label: '609 W' },
    ]
    expect(flightInterpretation(simulated, 'power', series)).toContain(
      'Thermal emits more optical power than Classical',
    )
    expect(
      flightInterpretation(simulated, 'power', { ...series, componentLabel: 'Fragment 1' }),
    ).toContain('Fragment 1')
    expect(flightInterpretation(values, 'power', { ...series, active: 'empirical' })).toBe(
      'Empirical has ended.',
    )
    const magnitude = [
      { ...shown[0]!, value: -2, label: '−2.00 mag' },
      { ...simulated[1]!, value: -1, label: '−1.00 mag' },
    ]
    expect(flightInterpretation(magnitude, 'received', series)).toContain('Thermal is brighter')
    expect(
      flightInterpretation(
        [{ ...magnitude[0]!, value: -1.001, label: '−1.00 mag' }, magnitude[1]!],
        'received',
        series,
      ),
    ).toContain('match at the displayed precision')
  })

  it('separates a threshold from the gaze field and compares like measures only', () => {
    expect(recoveryInterpretation('margin', [0], true)).toContain(
      'at the modeled visibility threshold',
    )
    expect(recoveryInterpretation('margin', [-1e-7], true)).toContain('below')
    expect(recoveryInterpretation('margin', [0.1], false)).toContain('outside the gaze field')
    expect(recoveryInterpretation('margin', [], true)).toContain('obscured')
    expect(recoveryInterpretation('loss', [0, 0, 0], true)).toContain('no loss')
    expect(recoveryInterpretation('loss', [1, 0.3, 0.7], true)).toContain('slow')
    expect(recoveryInterpretation('light', [0, 0.1], true)).toContain('Scattered')
    expect(recoveryInterpretation('dose', [3, 2, 1], true)).toContain('Direct')
  })
})
