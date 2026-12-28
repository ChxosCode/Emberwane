import { expect, it } from 'vitest'
import { referenceMeteor } from '../scenarios/meteors/fixture'
import { editableEntry } from './firstMeteor'

it.each(['GEM', 'PER'] as const)(
  'only offers supported %s trials from the existing population',
  (name) => {
    const { entry, shower } = referenceMeteor(name)
    expect(editableEntry(entry, shower, 'population')).toBe(true)
    expect(editableEntry({ ...entry, massMg: 0.001 }, shower, 'population')).toBe(false)
    expect(editableEntry({ ...entry, relativeKmS: 76 }, shower, 'reference')).toBe(false)
    const unsupported = {
      ...shower,
      populations: shower.populations.map((p) => ({ ...p, models: { thermal: null } })),
    }
    expect(editableEntry(entry, unsupported, 'reference')).toBe(false)
  },
)
