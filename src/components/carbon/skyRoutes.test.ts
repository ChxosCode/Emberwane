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
    expect(skyDestination('constructor')).toBeUndefined()
  })
})
