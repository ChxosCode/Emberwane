import { expect, it } from 'vitest'
import { windProfiles } from '../simulation/trains'
import { windProfileLabel } from './trainWind'

it('matches all three wind nodes by value, including resumed settings and one changed vector', () => {
  for (const [wind, label] of [
    [windProfiles.still, 'Still'],
    [windProfiles.east, 'East'],
    [windProfiles.shear, 'Shear'],
  ] as const) {
    expect(windProfileLabel(structuredClone(wind))).toBe(label)
    expect(windProfileLabel([wind[0], wind[1], { ...wind[2], northMS: 1 }])).toBe('Custom')
  }
})
