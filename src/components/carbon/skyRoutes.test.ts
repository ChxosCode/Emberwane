import { describe, expect, it } from 'vitest'
import { skyDestination, useSkyPages } from './skyRoutes'

describe('Carbon navigation within an observation', () => {
  it('returns from a live editor through search and the originating subject', () => {
    const nav = useSkyPages()
    nav.open('atmosphere', null, 24)
    nav.open('find', null, 12)
    nav.open('aurora', null, 88)
    expect(nav.back()).toMatchObject({ page: 'find', scroll: 88 })
    expect(nav.back()).toMatchObject({ page: 'atmosphere', scroll: 12 })
    expect(nav.back()).toMatchObject({ page: 'highlights', scroll: 24 })
    expect(nav.back()).toBeUndefined()
  })
  it('does not form a loop when Find and View all reopen each other', () => {
    const nav = useSkyPages()
    nav.open('overview')
    nav.open('find', null, 0, { section: null, meteorId: 'first-glint' })
    nav.open('overview')
    nav.open('overview')
    expect(nav.back()?.page).toBe('find')
    expect(nav.back()).toMatchObject({ page: 'overview', position: { meteorId: 'first-glint' } })
    expect(nav.back()?.page).toBe('highlights')
    expect(nav.back()).toBeUndefined()
    nav.open('conditions')
    nav.open('highlights')
    expect(nav.history.value).toEqual([])
  })
  it('keeps tool names separate from live section names', () => {
    expect(skyDestination('meteors')).toBe('shower')
    expect(skyDestination('landscape')).toBe('display')
    expect(skyDestination('clouds')).toBe('clouds')
    expect(skyDestination('cloudWind')).toBe('clouds')
    expect(skyDestination('cloudPlacements')).toBe('clouds')
    expect(skyDestination('cloudQuality')).toBe('display')
    expect(skyDestination('diskScale')).toBe('display')
    expect(skyDestination('constructor')).toBeUndefined()
  })
  it('retains the selected placement tab and scroll through quality, search and composition', () => {
    const nav = useSkyPages()
    nav.open('display')
    nav.open('find', null, 60)
    nav.open('clouds')
    nav.open('display', null, 105, null, 'placements')
    expect(nav.back()).toMatchObject({ page: 'clouds', scroll: 105, cloudTab: 'placements' })
    expect(nav.back()?.page).toBe('find')
    expect(nav.back()).toMatchObject({ page: 'display', scroll: 60 })
    nav.open('overview')
    const position = { section: 'clouds', meteorId: null } as const
    nav.open('display', null, 189, position, 'weather')
    expect(nav.back()).toMatchObject({
      page: 'overview',
      position,
      scroll: 189,
      cloudTab: 'weather',
    })
  })
})
