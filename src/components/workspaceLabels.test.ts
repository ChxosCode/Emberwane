import { expect, it } from 'vitest'
import { savedIdentities } from './workspaceLabels'

it('disambiguates same-name saves independent of sort order and equal save times', () => {
  const first = { id: 'abcdef01', name: 'Winter', modifiedAt: 123456789 }
  const second = { ...first, id: 'abcdef02' }
  const third = { ...first, id: 'fedcba98', name: 'WINTER' }
  const other = { ...first, id: 'other', name: 'Summer' }
  const list = [first, second, third, other]
  const labels = savedIdentities(list)
  expect(labels.has(other.id)).toBe(false)
  expect(new Set(labels.values()).size).toBe(3)
  expect(labels.get(first.id)).toContain('Saved')
  expect(savedIdentities(list.reverse())).toEqual(labels)
  expect(savedIdentities([first]).size).toBe(0)
})
