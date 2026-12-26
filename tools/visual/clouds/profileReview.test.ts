import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { resolveField } from './morphology'
import {
  createProfileReview,
  profileDiagnostic,
  profileDisplay,
  profileTotals,
} from './profileReview'
import { profileLabels } from './profiles'

let study: typeof import('./scenes')
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=c545' })
  vi.resetModules()
  study = await import('./scenes')
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('opens a single independent view and restores the recorded generator for each scene', () => {
  const s = study.initialSettings(study.scenes[1]!)
  expect(s).toMatchObject({
    profileLeft: 'detail',
    profileRight: 'smooth',
    profileView: 'final',
    profileVariant: 'integrated',
    axis: 'sampling',
    split: false,
    method: 'B',
    left: 'specialized',
    quality: 'standard',
  })
  s.profileRight = 'balanced'
  s.split = true
  const bank = study.initialSettings(study.scenes[2]!, s)
  expect(bank).toMatchObject({ left: 'sculpted', profileRight: 'balanced', split: true })
  expect(study.initialSettings(study.scenes[5]!, bank).left).toBe('specialized')
  expect(study.scenario(study.scenes[5]!)).not.toHaveProperty('profileLeft')
})

it('keeps a pin and the original letter mapping through blind side swaps', () => {
  const s = study.initialSettings(study.scenes[5]!)
  const field = resolveField(s, 'left')
  const review = createProfileReview(s, () => 0.25)
  review.pin('profileLeft')
  review.start('CL06')
  expect(review.session.pinned).toBe('profileRight')
  expect(review.label('profileLeft')).toBe('A')
  expect(s.profileLeft).toBe('smooth')
  review.swap()
  s.split = false
  review.pin('profileRight')
  expect(review.session.pinned).toBe('profileLeft')
  expect(review.label('profileLeft')).toBe('B')
  review.reveal('A')
  review.reveal('B')
  expect(review.label('profileLeft')).toBe(profileLabels.detail)
  expect(review.session.results).toEqual([{ scene: 'CL06', A: 'smooth', B: 'detail', vote: 'A' }])
  expect(resolveField(s, 'left')).toEqual(field)
  expect(s.split).toBe(false)
})

it('ignores abandoned trials and distinguishes a tie from a skipped vote without persisting preferences', () => {
  const s = study.initialSettings(study.scenes[1]!)
  const review = createProfileReview(s, () => 0.75)
  review.start('CL02')
  review.start('CL03')
  review.reveal('tie')
  s.profileRight = 'balanced'
  review.start('CL04')
  review.reveal('skip')
  expect(review.session.results).toEqual([
    { scene: 'CL03', A: 'detail', B: 'smooth', vote: 'tie' },
    { scene: 'CL04', A: 'detail', B: 'balanced', vote: 'skip' },
  ])
  s.profileRight = s.profileLeft
  review.start('CL06')
  expect(review.session.blind).toBeNull()
  expect(createProfileReview(s).session.results).toEqual([])
})

it('keeps scientific transmission separate from profile-dependent diagnostics', () => {
  const s = study.initialSettings(study.scenes[21]!)
  const field = resolveField(s, 'left')
  profileDiagnostic(s, 'transmission')
  expect(s.method).toBe('A')
  for (const view of ['sources', 'samples', 'rendered', 'raw'] as const) {
    profileDiagnostic(s, view)
    expect(s).toMatchObject({ method: 'B', profileView: view })
    profileDisplay(s, 'C')
    expect(s).toMatchObject({ method: 'C', profileView: 'final' })
  }
  expect(resolveField(s, 'left')).toEqual(field)
})

it('credits the same profile across shuffled labels and tracks ties separately from skips', () => {
  const totals = profileTotals([
    { scene: 'CL06', A: 'detail', B: 'balanced', vote: 'B' },
    { scene: 'CL04', A: 'balanced', B: 'detail', vote: 'A' },
    { scene: 'CL31', A: 'smooth', B: 'detail', vote: 'skip' },
    { scene: 'CL31', A: 'linear', B: 'smooth', vote: 'tie' },
  ])
  expect(Object.fromEntries(totals)).toEqual({ 'Balanced 448': 2, 'No preference': 1, Skipped: 1 })
})
