import { describe, expect, it } from 'vitest'
import { dominantLight, recoverySnapshot, starMargin, trainSnapshot } from './studyInterpretation'

describe('Train readings', () => {
  const source = { afterglow: 2.384e-14, persistent: 0.1999 }
  const received = {
    afterglow: 1.292e-14,
    persistent: 0.1083,
    flux: 0.1083,
    intrinsic: 0.1999,
    centroid: { azimuthDeg: 1, altitudeDeg: 20 },
    displacementM: 1124,
  }

  it('labels the two scales separately, keeping the faint afterglow and measured drift', () => {
    const { summary, rows } = trainSnapshot(received, source, false)
    expect(summary).toBe('Persistent light dominates at the source.')
    expect(rows).toEqual([
      ['Source · afterglow', '2.384e-14'],
      ['Source · persistent', '0.1999'],
      ['Received · afterglow', '1.292e-14'],
      ['Received · persistent', '0.1083'],
      ['Mean drift', '1,124 m'],
    ])
    const still = trainSnapshot({ ...received, displacementM: 0 }, source, true)
    expect(still.summary).toMatch(/^Partial flight/)
    expect(still.rows).toContainEqual(['Mean drift', '0 m'])
  })

  it('does not infer an obstruction or zero drift from a vanishing received signal', () => {
    const dim = { afterglow: 9.409e-197, persistent: 0 }
    const dark = {
      afterglow: 0,
      persistent: 0,
      intrinsic: 0,
      flux: 0,
      centroid: null,
      displacementM: 0,
    }
    const result = trainSnapshot({ ...dark, intrinsic: dim.afterglow }, dim, false)
    expect(result.summary).toBe('No modeled light reaches the site at this instant.')
    expect(result.rows).toContainEqual(['Source · afterglow', '9.409e-197'])
    expect(result.rows).toContainEqual(['Mean drift', 'Unavailable'])
    expect(trainSnapshot(dark, dark, false).summary).toMatch(/emits no light/)
    expect(trainSnapshot(null, undefined, false).summary).toMatch(/unavailable/)
  })

  it('compares the source components before rounding', () => {
    expect(dominantLight(0.200001, 0.2)).toMatch(/^Afterglow dominates/)
    expect(dominantLight(0.2, 0.2)).toMatch(/equal/)
    expect(dominantLight(NaN, 1)).toMatch(/unavailable/)
  })
})

describe('Recovery readings', () => {
  const target = {
    hip: 104756,
    magnitude: 5.25,
    contrastLimitMag: 5.314,
    baselineLimitMag: 5.314,
    marginMag: -0.052,
    inField: true,
    blocked: false,
  }

  it('uses the effective margin for the selected observer, separate from the alternative limits', () => {
    const a = recoverySnapshot('A', target, 0.116, '')
    expect(a.title).toContain('Observer A')
    expect(a.summary).toBe('HIP 104756 is below the modeled visibility threshold.')
    expect(a.rows).toEqual([
      ['Effective margin', '−0.052 mag'],
      ['Contrast-only margin', '+0.064 mag'],
      ['Baseline margin', '+0.064 mag'],
      ['Sensitivity loss', '0.116 mag'],
    ])
    const b = recoverySnapshot('B', { ...target, marginMag: 0.064 }, 0, '')
    expect(b.title).toContain('Observer B')
    expect(b.summary).toMatch(/above the modeled visibility threshold/)
    expect(b.rows).toContainEqual(['Effective margin', '+0.064 mag'])
  })

  it('distinguishes the model threshold from an actual sighting, even at very small margins', () => {
    const point = { ...target, hip: null, marginMag: 0 }
    expect(recoverySnapshot('B', point, 0, '').summary).toBe(
      'The custom star is at the modeled visibility threshold.',
    )
    expect(starMargin({ ...point, marginMag: -2e-5 })).toMatch(/below/)
    expect(starMargin({ ...point, inField: false, marginMag: 1 })).toMatch(/outside the gaze field/)
    expect(starMargin(null)).toMatch(/unavailable/)
    const masked = recoverySnapshot('A', { ...target, blocked: true, marginMag: -Infinity }, 0, '')
    expect(masked.summary).toMatch(/obscured/)
    expect(masked.rows).toEqual([['Sensitivity loss', '0 mag']])
  })

  it('withholds target conclusions during replacement and never carries over old margins', () => {
    const pending = recoverySnapshot('B', null, undefined, 'Updating observer B · Time held')
    expect(pending.summary).toMatch(/^Updating observer B/)
    expect(pending.rows).toEqual([])
    const failed = recoverySnapshot(
      'A',
      target,
      0.116,
      'Recovery update failed · Previous readings shown',
    )
    expect(failed.summary).toMatch(/^Recovery update failed/)
    expect(failed.rows).toEqual([['Previous sensitivity loss', '0.116 mag']])
  })
})
