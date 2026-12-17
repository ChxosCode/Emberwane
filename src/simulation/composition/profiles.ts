import { elements, type CompositionSettings, type Inventory } from './types'

export const compositionVersion = 1
const uniform = Object.freeze({ sodium: 1, magnesium: 1, iron: 1, other: 1 })

// Palme & Zipfel, Table 3, Orgueil mean. Only the first recipe is observed.
// The Na variants exchange material with the untracked balance.
function analogue(sodium: number): CompositionSettings {
  const magnesium = 0.0958
  const iron = 0.1847
  return Object.freeze({
    fractions: Object.freeze({ sodium, magnesium, iron, other: 1 - (sodium + magnesium + iron) }),
    preferences: uniform,
  })
}

export const compositionProfiles = Object.freeze({
  ci: analogue(0.005048),
  depleted: analogue(0.0005048),
  enriched: analogue(0.020192),
})

export type CompositionProfileId = keyof typeof compositionProfiles

export function sumInventory(v: Inventory) {
  return v.sodium + v.magnesium + v.iron + v.other
}

/** Copy before compiling so later edits cannot recolor earlier solutions. */
export function validateComposition(settings: CompositionSettings): CompositionSettings {
  const { fractions, preferences } = settings
  for (const i of elements) {
    const f = fractions[i]
    const k = preferences[i]
    if (!(Number.isFinite(f) && f >= 0 && f <= 1))
      throw new RangeError('Expected a mass fraction from 0 to 1')
    if (!(k > 0 && Number.isFinite(k)))
      throw new RangeError('Expected a positive release preference')
  }
  if (Math.abs(sumInventory(fractions) - 1) > 1e-12)
    throw new RangeError('Composition fractions must total 100%')
  return Object.freeze({
    fractions: Object.freeze({ ...fractions }),
    preferences: Object.freeze({ ...preferences }),
  })
}
