import type { RGB } from '../emission'

/** Illustrative V reflectance presets. The relative RGB tints are for
 * visual comparisons and do not redefine the scalar reflectance. */
function material(name: string, reflectance: number, tint: RGB) {
  return Object.freeze({ name, reflectance, tint: Object.freeze(tint) })
}

export const materials = Object.freeze({
  gray: material('Neutral gray', 0.18, [1, 1, 1]),
  conifer: material('Conifers', 0.05, [0.55, 1, 0.6]),
  grass: material('Grass', 0.2, [0.64, 1, 0.32]),
  soil: material('Soil', 0.12, [1, 0.68, 0.44]),
  darkRock: material('Dark rock', 0.08, [0.8, 0.87, 1]),
  lightRock: material('Light rock', 0.32, [1, 0.95, 0.84]),
  snow: material('Snow', 0.75, [0.91, 0.95, 1]),
})
export type MaterialId = keyof typeof materials
