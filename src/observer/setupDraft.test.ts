import { describe, expect, it } from 'vitest'
import { computed } from 'vue'
import { geminidShower, peakDateUtc, perseidShower } from '../simulation/showers'
import { numericalOnlyShower } from '../simulation/showers/fixture'
import { defaultConditions } from '../simulation/visibility/environment'
import type { ObservationSetup } from './observationSetup'
import {
  previewSetup,
  setupConsequences,
  setupDraft,
  snapshotSetup,
  type SetupContext,
} from './setupDraft'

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
    expect(preview.value.assessment).toMatchObject({
      season: 'inactive',
      radiant: 'unavailable',
      label: 'Out of season',
      favorable: false,
    })
    expect(per).toEqual({
      shower: perseidShower,
      model: 'empirical',
      minimumMg: 0.022,
      profile: 'reference',
      structure: 'intact',
    })
    draft.location.date = peakDateUtc(per.shower, 2026)
    expect(preview.value.radiant?.altitudeDeg).toBeCloseTo(52.21, 2)
    expect(preview.value.assessment).toMatchObject({
      season: 'active',
      illumination: 'night',
      radiant: 'high',
      layers: 'flights',
      favorable: true,
      warnings: [],
    })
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
    expect(guide.assessment).toMatchObject({
      layers: 'sky',
      label: 'Meteor flights off',
      favorable: false,
    })
    draft.options.entries = true
    const markers = previewSetup(draft)!
    expect(markers.radiant).toEqual(physical.radiant)
    expect(markers.assessment).toMatchObject({
      layers: 'markers',
      label: 'Entry markers only',
      favorable: false,
    })
    draft.options.flights = true
    expect(previewSetup(draft)!.assessment).toEqual(physical.assessment)
  })

  it('previews visibility warnings without rejecting difficult observing conditions', () => {
    const draft = setupDraft(original)
    draft.location.date = '2024-12-14'
    expect(previewSetup(draft)?.assessment).toMatchObject({
      moonlight: true,
      label: 'Bright moonlight',
      favorable: false,
    })
    draft.options.conditions = { ...draft.options.conditions, moonlight: false }
    expect(previewSetup(draft)?.assessment).toMatchObject({ moonlight: false, warnings: [] })
    draft.current = draft.choices.find((c) => c.shower.id === 'PER')!
    draft.location.date = '2026-08-13'
    for (const [time, warning] of [
      ['00:00', 'Daylight'],
      ['02:00', 'Twilight'],
      ['03:00', 'Low radiant'],
    ] as const) {
      draft.location.time = time
      expect(previewSetup(draft)?.assessment).toMatchObject({ label: warning, favorable: false })
    }
    draft.location.latitudeDeg = -90
    expect(previewSetup(draft)!.radiant!.altitudeDeg).toBeLessThan(0)
    draft.location.latitudeDeg = 91
    expect(previewSetup(draft)).toBeNull()
    draft.location.latitudeDeg = 45
    draft.location.time = ''
    expect(previewSetup(draft)).toBeNull()
  })

  it('reports simultaneous limitations in priority order and respects lighting overrides', () => {
    const draft = setupDraft(original)
    draft.current = draft.choices.find((c) => c.shower.id === 'PER')!
    draft.location.time = '18:00'
    draft.options.flights = false
    expect(previewSetup(draft)?.assessment).toMatchObject({
      warnings: ['Meteor flights off', 'Out of season', 'Daylight'],
      label: 'Meteor flights off',
      advice: expect.stringContaining('Enable flights'),
    })
    draft.options.entries = true
    expect(previewSetup(draft)?.assessment.warnings).toEqual([
      'Entry markers only',
      'Out of season',
      'Daylight',
    ])
    draft.options.flights = true
    expect(previewSetup(draft)?.assessment.label).toBe('Out of season')
    draft.location.date = '2026-08-13'
    draft.location.latitudeDeg = -45
    const daylight = previewSetup(draft)!
    expect(daylight.assessment).toMatchObject({
      illumination: 'daylight',
      radiant: 'below',
      warnings: ['Daylight', 'Radiant below horizon'],
      advice: expect.stringContaining('darker time'),
      favorable: false,
    })
    draft.options.conditions = { ...draft.options.conditions, sunlight: false }
    expect(previewSetup(draft)?.assessment).toMatchObject({
      illumination: 'sunlight-off',
      warnings: ['Radiant below horizon'],
      label: 'Radiant below horizon',
      advice: expect.stringContaining('another time or site'),
    })
  })

  it('keeps peak activity independent of local darkness, the mass filter and the observer', () => {
    const draft = setupDraft(original)
    const dark = previewSetup(draft)!
    expect(dark.assessment.favorable).toBe(true)
    draft.options.conditions = { ...draft.options.conditions, skyMag: 17, observerSeed: 99 }
    draft.current.minimumMg = 0.2
    const urban = previewSetup(draft)!
    expect(urban.activity).toBe(dark.activity)
    expect(urban.assessment).toMatchObject({ favorable: false, advice: '', label: '' })
  })

  it('suspends invalid astronomical readings and accepts corrected boundary values', () => {
    const draft = setupDraft(original)
    const valid = { ...draft.location }
    for (const invalid of [
      { latitudeDeg: NaN },
      { longitudeDeg: NaN },
      { elevationM: NaN },
      { longitudeDeg: -181 },
      { elevationM: -501 },
      { elevationM: 10001 },
      { date: '' },
      { date: '2026-02-29' },
      { date: '1899-12-31' },
      { date: '2101-01-01' },
      { time: '24:00' },
      { time: '08:00:00.123' },
    ]) {
      Object.assign(draft.location, valid, invalid)
      expect(previewSetup(draft)).toBeNull()
    }
    for (const { date, latitudeDeg, longitudeDeg, elevationM } of [
      { date: '1900-01-01', latitudeDeg: -90, longitudeDeg: -180, elevationM: -500 },
      { date: '2100-12-31', latitudeDeg: 90, longitudeDeg: 180, elevationM: 10000 },
    ]) {
      Object.assign(draft.location, {
        date,
        latitudeDeg,
        longitudeDeg,
        elevationM,
        time: '23:59:59',
      })
      expect(previewSetup(draft)?.observation.epochUtcMs).toBe(Date.parse(date + 'T23:59:59Z'))
    }
  })
})

describe('Observation consequences', () => {
  const existing: SetupContext = {
    hasObservation: true,
    currentUtcMs: original.observation.epochUtcMs + 61000,
    example: false,
    origin: null,
    playing: false,
    hasSavedWork: false,
    featured: true,
  }

  it('retains the restart action even with unchanged fields and distinguishes the clock from the start', () => {
    const unchanged = previewSetup(setupDraft(original))!
    expect(setupConsequences(existing, unchanged)).toMatchObject({
      action: 'Restart observation',
      start: '14 Dec 2026 · 08:00:00 UTC',
      current: '14 Dec 2026 · 08:01:01 UTC',
      playback: 'Paused · 1×',
      view: 'Centers the radiant. Clears featured replay.',
      warning: '',
      replacement: '',
    })
    expect(setupConsequences(existing, null)).toMatchObject({ start: '', view: '' })
  })

  it('names the parked sky and warns about work, without implying it will resume', () => {
    const draft = setupDraft(original)
    draft.location.latitudeDeg = -90
    const current: SetupContext = {
      ...existing,
      example: true,
      playing: true,
      hasSavedWork: true,
      featured: false,
      origin: {
        name: 'Perseids',
        time: '13 Aug 2026 · 08:18:15 UTC',
        demo: false,
        playing: true,
        rate: 10,
        hasExperiment: true,
        summary: 'Perseids · Resumes at 10×',
      },
    }
    const result = setupConsequences(current, previewSetup(draft))
    expect(result).toMatchObject({
      action: 'Start custom observation',
      playback: 'Playing · 1×',
      view: 'Keeps your direction.',
      replacement: 'Ends example and replaces Perseids · 13 Aug 2026 · 08:18:15 UTC.',
      warning: 'Clears saved experiments',
    })
  })

  it('distinguishes a direct demo from a guided visit started in that demo', () => {
    const demo = { ...existing, hasObservation: false, featured: false }
    const draft = setupDraft(original)
    draft.location.date = '2026-05-15'
    const inactive = previewSetup(draft)
    expect(setupConsequences(demo, inactive)).toMatchObject({
      action: 'Start observation',
      current: '',
      view: 'Keeps your direction.',
      replacement: '',
    })
    const visit = {
      ...existing,
      example: true,
      origin: {
        name: 'Fictional demo',
        time: '00:01:00',
        demo: true,
        playing: true,
        rate: 1,
        hasExperiment: false,
        summary: 'Fictional demo · Resumes at 1×',
      },
    }
    expect(setupConsequences(visit, inactive).replacement).toMatch(/return to the demo/)
  })
})
