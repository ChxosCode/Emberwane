import { physicalKey, type EntryIdentity } from '../arrivals/identity'
import { randomStream } from '../arrivals/sampling'
import { resolveMaterial, type MaterialProfileId } from '../materials'
import type { FragmentSettings, FragmentMode, TriggerKind } from './types'

export type Structure = 'intact' | FragmentMode | 'mixed'
export const structureLabels: Record<Structure, string> = {
  intact: 'Disabled',
  split: 'Single breakup',
  dust: 'Sudden dust',
  erosion: 'Continuous erosion',
  combined: 'Combined',
  mixed: 'Mixed structures',
}
export const triggerLabels: Record<
  TriggerKind,
  { name: string; unit: string; max: number; initial: number }
> = {
  pressure: { name: 'Pressure', unit: 'kPa', max: 100000, initial: 10 },
  time: { name: 'Time from entry', unit: 's', max: 1000, initial: 1.15 },
  altitude: { name: 'Descending altitude', unit: 'km', max: 120, initial: 93.5 },
  temperature: { name: 'Surface temperature', unit: 'K', max: 10000, initial: 1600 },
  heating: { name: 'Incident heat', unit: 'MJ/m²', max: 1e6, initial: 10 },
  mass: { name: 'Remaining mass', unit: '%', max: 100, initial: 50 },
}

// Fixed physical controls for reproducible comparisons. Weights and failure
// thresholds are hypotheses. No rates are fitted to the observation archive.
export function breakupDefaults(mode: FragmentMode): FragmentSettings {
  const base: FragmentSettings = {
    mode,
    trigger: 'pressure',
    threshold: 10,
    count: 8,
    fraction: 1,
    dustFraction: 0.5,
    minDiameterUm: 20,
    maxDiameterUm: 90,
    index: 2,
    bins: 3,
    batches: 3,
    erosion: 0.1,
  }
  switch (mode) {
    case 'split':
      return base
    case 'dust':
      return {
        ...base,
        trigger: 'altitude',
        threshold: 93.5,
        fraction: 1 / 3,
        minDiameterUm: 7,
        bins: 4,
      }
    case 'erosion':
      return {
        ...base,
        threshold: 2.5,
        fraction: 0.45,
        minDiameterUm: 150,
        maxDiameterUm: 350,
        erosion: 0.2,
        bins: 2,
        batches: 4,
      }
    case 'combined':
      return {
        ...base,
        threshold: 5,
        fraction: 0.7,
        count: 3,
        minDiameterUm: 150,
        maxDiameterUm: 350,
        erosion: 0.2,
        bins: 2,
        batches: 4,
      }
  }
}
export const STRUCTURE_VERSION = 'structure-v1'
export function structuralSettings(
  entry: EntryIdentity,
  structure: Structure,
  profile: MaterialProfileId = 'reference',
  realization = 0,
): FragmentSettings | undefined {
  if (structure === 'intact') return undefined
  if (!Object.hasOwn(structureLabels, structure))
    throw new RangeError('Unknown fragmentation profile')
  if (structure !== 'mixed') return breakupDefaults(structure)
  const { porosity } = resolveMaterial(entry, profile, realization)
  const draw = (property: string) =>
    randomStream(physicalKey(entry), STRUCTURE_VERSION, realization, property)()
  if (draw('susceptibility') >= 0.1 + 0.35 * porosity) return undefined
  const q = draw('mechanism')
  const mode = q < 0.5 ? 'erosion' : q < 0.75 ? 'split' : q < 0.9 ? 'dust' : 'combined'
  const settings = breakupDefaults(mode)
  return {
    ...settings,
    trigger: 'pressure',
    threshold: (2 + 14 * draw('failure')) * (1 - 0.5 * porosity),
  }
}
