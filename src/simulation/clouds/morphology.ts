// Research identifiers are separate from the weather revision. Original
// has no override. Revision 2 is reserved for a future adopted generator.
export type Generator = 'original' | 'sculpted' | 'cellular' | 'specialized'
export interface Structure {
  development: number
  clustering: number
  variation: number
  billow: number
  erosion: number
  shear: number
  lifecycle: number
  length: number
  curvature: number
  definition: number
}
export interface Morphology {
  version: 1
  generator: Exclude<Generator, 'original'>
  low: Structure
  high: Structure
}

export function defaultStructure(): Structure {
  return {
    development: 0.5,
    clustering: 0.5,
    variation: 0.5,
    billow: 0.5,
    erosion: 0.5,
    shear: 0.25,
    lifecycle: 0.5,
    length: 0.5,
    curvature: 0.5,
    definition: 0.5,
  }
}
