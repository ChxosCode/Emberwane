import { sumInventory } from './profiles'
import { elements, type Inventory } from './types'

export function scaleInventory(a: Inventory, factor: number): Inventory {
  return {
    sodium: a.sodium * factor,
    magnesium: a.magnesium * factor,
    iron: a.iron * factor,
    other: a.other * factor,
  }
}

export function evaporated(birth: Inventory, solid: Inventory): Inventory {
  return {
    sodium: birth.sodium - solid.sodium,
    magnesium: birth.magnesium - solid.magnesium,
    iron: birth.iron - solid.iron,
    other: birth.other - solid.other,
  }
}

/** A passive composition history parameterized by the physical fraction of
 * mass remaining. Each query is independent of all earlier queries. */
export function fractionation(birth: Inventory, preferences: Inventory) {
  const initial = sumInventory(birth)
  const present = elements.filter((i) => birth[i] > 0)
  // Normalize by the highest active preference to keep the derivative
  // representable. Uniform and single-species cases need no root solve.
  const max = Math.max(...present.map((i) => preferences[i]))
  if (present.every((i) => preferences[i] === max))
    return (remaining: number, rate: number) => ({
      solidMg: scaleInventory(birth, remaining),
      rateMgS: scaleInventory(birth, rate / initial),
    })
  const k = (i: keyof Inventory) => (birth[i] > 0 ? preferences[i] / max : 1)
  const na = k('sodium'),
    mg = k('magnesium'),
    fe = k('iron'),
    rest = k('other')
  const mean =
    (na * birth.sodium + mg * birth.magnesium + fe * birth.iron + rest * birth.other) / initial
  return (remaining: number, rate: number) => {
    // For positive k, M(x) = sum b_i exp(-k_i x) decreases strictly.
    // log M is convex, so Newton steps starting from the initial tangent
    // approach the unique solution from below. Work in the log domain to
    // handle very small surviving grains without an absolute mass tolerance.
    const target = initial * remaining
    let x = -Math.log(remaining) / mean
    for (let step = 0; step < 64; step++) {
      const a = birth.sodium * Math.exp(-na * x)
      const b = birth.magnesium * Math.exp(-mg * x)
      const c = birth.iron * Math.exp(-fe * x)
      const d = birth.other * Math.exp(-rest * x)
      const total = a + b + c + d
      const weighted = na * a + mg * b + fe * c + rest * d
      if (Math.abs(total - target) <= 1e-14 * target && weighted > 0) {
        // Multiply by each allocation fraction, never by the amount lost
        // in a preceding frame. The shared normalization preserves R(t).
        return {
          solidMg: { sodium: a, magnesium: b, iron: c, other: d },
          rateMgS: {
            sodium: rate * ((na * a) / weighted),
            magnesium: rate * ((mg * b) / weighted),
            iron: rate * ((fe * c) / weighted),
            other: rate * ((rest * d) / weighted),
          },
        }
      }
      x += Math.log(total / target) * (total / weighted)
    }
    throw new RangeError('Cannot resolve elemental release for these preferences')
  }
}
