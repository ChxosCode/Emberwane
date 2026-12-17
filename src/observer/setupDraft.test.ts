import { describe, expect, it } from 'vitest'
import { computed } from 'vue'
import { geminidShower, peakDateUtc, perseidShower } from '../simulation/showers'
import { numericalOnlyShower } from '../simulation/showers/fixture'
import { defaultConditions } from '../simulation/visibility/environment'
import type { ObservationSetup } from './observationSetup'
import { previewSetup, setupDraft, snapshotSetup } from './setupDraft'

const original: ObservationSetup = {
  shower: geminidShower,
  observation: {
    epochUtcMs: Date.UTC(2026, 11, 14, 8),
    site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
  },
  landscapeId: 'mountain-valley',
  conditions: { ...defaultConditions },
  seed: 37,
  model: 'thermal',
  profile: 'mixture',
  structure: 'dust',
  minimumMg: 10,
  entries: false,
  flights: true,
  enhanced: true,
  spectral: true,
  optics: 'reference',
  paths: true,
}

describe('Sky map drafts', () => {
  it('remembers each physical configuration within a visit and keeps shared fields separate', () => {
    const draft = setupDraft(original)
    const preview = computed(() => previewSetup(draft)!)
    const gem = draft.current
    const per = draft.choices.find((c) => c.shower.id === 'PER')!
    expect(preview.value.activity).toBeGreaterThan(0.99)
    draft.current = per
    expect(preview.value.activity).toBe(0)
    expect(preview.value.advice).toMatch(/Out of season/)
    expect(per).toEqual({
      shower: perseidShower,
      model: 'empirical',
      minimumMg: 0.022,
      profile: 'reference',
      structure: 'intact',
    })
    draft.location.date = peakDateUtc(per.shower, 2026)
    expect(preview.value.radiant?.altitudeDeg).toBeCloseTo(52.21, 2)
    expect(preview.value.advice).toMatch(/dark sky/)
    const activity = preview.value.activity
    per.model = 'classical'
    per.minimumMg = 0.05
    draft.options.seed = 42
    draft.options.conditions = { ...draft.options.conditions, moonlight: false }
    draft.current = gem
    expect(draft.current).toMatchObject({
      model: 'thermal',
      minimumMg: 10,
      structure: 'dust',
      profile: 'mixture',
    })
    expect(draft.location.date).toBe('2026-08-13')
    expect(preview.value.radiant).toBeNull()
    draft.current = per
    expect(preview.value.activity).toBe(activity)
    const setup = snapshotSetup(draft, preview.value.observation)
    expect(structuredClone(setup)).toEqual(setup)
    draft.options.seed = 123
    draft.options.conditions.moonlight = true
    draft.location.elevationM = 568
    per.minimumMg = 1
    expect(setup).toEqual({
      ...original,
      shower: perseidShower,
      model: 'classical',
      minimumMg: 0.05,
      profile: 'reference',
      structure: 'intact',
      observation: { ...original.observation, epochUtcMs: Date.UTC(2026, 7, 13, 8) },
      seed: 42,
      conditions: { ...original.conditions, moonlight: false },
    })
    expect(original.conditions.moonlight).toBe(true)
    expect(original.observation.site.elevationM).toBe(180)
    const reopened = setupDraft(original)
    expect(reopened.choices.find((c) => c.shower.id === 'PER')?.minimumMg).toBe(0.022)
  })

  it('stages a supplied noncatalog shower with its supported default', () => {
    const draft = setupDraft({ ...original, shower: numericalOnlyShower, model: 'empirical' })
    expect(draft.current.shower).toBe(numericalOnlyShower)
    expect(draft.current.model).toBe('thermal')
    expect(draft.choices.map((c) => c.shower.id)).toEqual(['GEM', 'PER', 'TEST'])
  })

  it('uses the calendar only with both simulation layers off', () => {
    const draft = setupDraft(original)
    const physical = previewSetup(draft)!
    draft.options.flights = false
    const guide = previewSetup(draft)!
    expect(guide.radiant?.azimuthDeg).toBeCloseTo(196.8, 1)
    expect(guide.activity).toBe(physical.activity)
    draft.options.entries = true
    expect(previewSetup(draft)!.radiant).toEqual(physical.radiant)
  })

  it('previews visibility warnings without rejecting difficult observing conditions', () => {
    const draft = setupDraft(original)
    draft.location.date = '2024-12-14'
    expect(previewSetup(draft)?.advice).toMatch(/Moonlight/)
    draft.options.conditions = { ...draft.options.conditions, moonlight: false }
    expect(previewSetup(draft)?.caution).toBe(false)
    draft.current = draft.choices.find((c) => c.shower.id === 'PER')!
    draft.location.date = '2026-08-13'
    for (const [time, warning] of [
      ['00:00', 'Daylight'],
      ['02:00', 'Twilight'],
      ['03:00', 'Low radiant'],
    ] as const) {
      draft.location.time = time
      expect(previewSetup(draft)?.advice).toContain(warning)
    }
    draft.location.latitudeDeg = -90
    expect(previewSetup(draft)!.radiant!.altitudeDeg).toBeLessThan(0)
    draft.location.latitudeDeg = 91
    expect(previewSetup(draft)).toBeNull()
    draft.location.latitudeDeg = 45
    draft.location.time = ''
    expect(previewSetup(draft)).toBeNull()
  })
})
