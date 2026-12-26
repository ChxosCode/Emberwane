import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})
it.each([
  ['c55', 'balanced', 'linear', ['balanced', 'linear', 'detail']],
  ['c545', 'detail', 'smooth', ['detail', 'smooth', 'linear', 'balanced']],
] as const)(
  'keeps %s defaults and preserves the selected profile across changes',
  async (phase, left, right, profiles) => {
    vi.stubGlobal('location', { search: '?phase=' + phase })
    vi.resetModules()
    const { scenes, initialSettings } = await import('./scenes')
    const { viewerProfiles } = await import('./profileReview')
    expect(Object.keys(viewerProfiles)).toEqual(profiles)
    const state = initialSettings(scenes[1]!)
    expect(state).toMatchObject({
      profileLeft: left,
      profileRight: right,
      split: false,
      method: 'B',
      profileView: 'final',
      profileVariant: 'integrated',
      left: 'specialized',
    })
    const changed = initialSettings(scenes[2]!, {
      ...state,
      profileLeft: 'linear',
      profileRight: 'detail',
      split: true,
    })
    expect(changed).toMatchObject({
      profileLeft: 'linear',
      profileRight: 'detail',
      split: true,
      left: 'sculpted',
    })
    expect(scenes.length).toBe(35)
  },
)

it('opens D.1.5 on Evolved at Balanced 448 and carries High 640 between scenes', async () => {
  vi.stubGlobal('location', { search: '?phase=d15' })
  vi.resetModules()
  const { scenes, initialSettings } = await import('./scenes')
  const { viewerProfiles } = await import('./profileReview')
  expect(Object.keys(viewerProfiles)).toEqual(['balanced', 'linear', 'detail', 'high'])
  const start = initialSettings(scenes[1]!)
  expect(start).toMatchObject({ art: 'evolved', artOther: 'original-b', profileLeft: 'balanced' })
  start.profileLeft = 'high'
  expect(initialSettings(scenes[2]!, start).profileLeft).toBe('high')
})
