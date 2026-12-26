import { expect, it } from 'vitest'
import { candidates, mainProfiles, requestTrial, trialOrder } from './profileTiming'
import { verifyWindow } from './reconstructionTiming'

it('balances position and predecessor across the four main rounds', () => {
  const adjacent = new Set<string>()
  const rows = mainProfiles.map((_, i) => {
    const order = trialOrder(mainProfiles, i)
    expect(order.at(i % 2 ? -1 : 0)).toBe('clear')
    const withoutClear = order.filter((t) => t !== 'clear')
    expect(new Set(withoutClear)).toEqual(new Set(mainProfiles))
    for (const [j, trial] of withoutClear.slice(1).entries())
      adjacent.add(withoutClear[j] + '-' + trial)
    return withoutClear
  })
  for (let i = 0; i < 4; i++) expect(new Set(rows.map((r) => r[i]))).toEqual(new Set(mainProfiles))
  expect(adjacent.size).toBe(12)
  expect(trialOrder(['priorSmooth', 'smooth'], 1)).toEqual(['smooth', 'priorSmooth', 'clear'])
})

it('keeps the traversal, glow and filtering inputs stable while isolating experimental shader changes', () => {
  for (const trial of candidates) {
    const settings = requestTrial(trial, 'byte')
    expect(settings).toMatchObject({
      method: 'B',
      profileView: 'final',
      precision: 'byte',
      filterLeft: 'linear',
      filterRight: 'linear',
      spacingM: 350,
      maxSamples: 64,
    })
    expect(settings.profileLeft).toBe(settings.profileRight)
  }
  expect(requestTrial('legacy', 'auto')).toEqual({
    ...requestTrial('detail', 'auto'),
    profileVariant: 'baseline',
  })
  expect(requestTrial('priorLinear', 'auto')).toEqual({
    ...requestTrial('linear', 'auto'),
    profileVariant: 'baseline',
  })
  expect(requestTrial('priorSmooth', 'auto')).toEqual({
    ...requestTrial('smooth', 'auto'),
    profileVariant: 'baseline',
  })
  expect(requestTrial('prefilter', 'auto')).toEqual({
    ...requestTrial('smooth', 'auto'),
    profileVariant: 'prefilter',
  })
  expect(requestTrial('clear', 'auto').method).toBe('off')
})

it('requires azimuth samples to follow UTC, including guards and a pan across north', () => {
  const still = { start: 40, end: 140 }
  const moving = { ...still, pan: { center: 0, span: 10 } }
  const draws = [
    [20, 355],
    [40, 355],
    [75, 358.5],
    [90, 0],
    [130, 4],
    [140, 5],
    [160, 5],
  ].map(([utc, azimuth]) => ({
    utc: utc!,
    wall: utc! + 100,
    azimuth: azimuth!,
    flight: false,
    gpuMs: null,
  }))
  expect(verifyWindow(moving, draws, false).count).toBe(5)
  expect(() => verifyWindow(still, draws, false)).toThrow(/Unexpected camera path/)
  expect(() =>
    verifyWindow(
      moving,
      draws.map((d) => ({ ...d, azimuth: 0 })),
      false,
    ),
  ).toThrow(/pan position/)
  expect(() =>
    verifyWindow(
      moving,
      draws.map((d) => ({ wall: d.wall, utc: d.utc, flight: d.flight, gpuMs: null })),
      false,
    ),
  ).toThrow(/pan position/)
})
