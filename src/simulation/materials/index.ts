import { physicalKey, type EntryIdentity } from '../arrivals/identity'
import { randomStream } from '../arrivals/sampling'
import { referenceBody, type Body } from '../physics/body'
import { referenceMaterial, validateThermal, type ThermalMaterial } from '../physics/thermal'
import { prepareDistribution, type Distribution } from './distribution'

export type { Distribution } from './distribution'
export type MaterialProfileId = 'reference' | 'variable' | 'mixture'
type Parameter = Exclude<keyof ThermalMaterial, 'bulkDensityKgM3'> | 'ablationS2M2'

export interface MaterialFamily {
  readonly id: string
  readonly name: string
  readonly weight: number
  readonly grainDensityKgM3: number
  readonly bulkDensityKgM3: Distribution
  /** Unspecified properties retain their 3D reference values. */
  readonly properties?: Readonly<Partial<Record<Parameter, Distribution>>>
}

export interface MaterialProfile<Id extends string = MaterialProfileId> {
  readonly id: Id
  readonly version: number
  readonly name: string
  readonly description: string
  readonly families: readonly MaterialFamily[]
}

export interface ResolvedMaterial<Id extends string = MaterialProfileId> {
  readonly profileId: Id
  readonly profileVersion: number
  readonly realization: number
  readonly familyId: string
  readonly familyName: string
  readonly familyProbability: number
  readonly densityMinKgM3: number
  readonly densityMaxKgM3: number
  readonly meanDensityKgM3: number
  readonly grainDensityKgM3: number
  readonly porosity: number
  readonly thermal: ThermalMaterial
  readonly classical: Body
}

const SAMPLER = 'material-v1'
const validId = (s: string) => typeof s === 'string' && /^[A-Za-z0-9_-]+$/.test(s)
const label = (s: string) => typeof s === 'string' && !!s.trim()
const immutable = (d: Distribution) => Object.freeze({ ...d })

function prepareFamily(source: MaterialFamily) {
  const { id, name, weight, grainDensityKgM3 } = source
  if (!validId(id) || !label(name) || !Number.isFinite(weight) || weight <= 0)
    throw new RangeError('Invalid material family or weight')
  const density = prepareDistribution(source.bulkDensityKgM3)
  if (!(density.min > 0 && Number.isFinite(grainDensityKgM3) && density.max <= grainDensityKgM3))
    throw new RangeError('Expected 0 < bulk density ≤ grain density')
  const lower = { ...referenceMaterial, bulkDensityKgM3: density.min }
  const upper = { ...referenceMaterial, bulkDensityKgM3: density.max }
  const properties: Partial<Record<Parameter, Distribution>> = {}
  const overrides = Object.entries(source.properties ?? {}).map(([key, d]) => {
    if (
      key !== 'ablationS2M2' &&
      (key === 'bulkDensityKgM3' || !Object.hasOwn(referenceMaterial, key))
    )
      throw new RangeError('Unknown material parameter ' + key)
    const field = key as Parameter
    const dist = prepareDistribution(d)
    if (field === 'ablationS2M2') {
      if (dist.min < 0) throw new RangeError('Negative classical ablation coefficient')
    } else {
      lower[field] = dist.min
      upper[field] = dist.max
    }
    properties[field] = immutable(d)
    return { field, dist }
  })
  // Check support, including the lightest drag with strongest heating.
  if (lower.dragCoefficient <= 0 || upper.heatTransfer > 2 * lower.dragCoefficient)
    throw new RangeError('Heat transfer exceeds drag budget')
  for (const material of [lower, upper])
    validateThermal({
      material,
      law: 'evaporation',
      surfaceMassFraction: 1,
      backgroundTemperatureK: 280,
    })
  const family = Object.freeze({
    id,
    name,
    weight,
    grainDensityKgM3,
    bulkDensityKgM3: immutable(source.bulkDensityKgM3),
    properties: Object.freeze(properties),
  })
  return { family, density, overrides }
}

/** Snapshot a recipe once. Experiment and benchmark callers can use custom
 * profiles here without editing the registry used by the sky worker. */
export function prepareMaterialProfile<Id extends string>(source: MaterialProfile<Id>) {
  const { id, name, description, version } = source
  if (
    !validId(id) ||
    !label(name) ||
    !label(description) ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    !Array.isArray(source.families) ||
    !source.families.length
  )
    throw new RangeError('Invalid material profile')
  const families = source.families.map(prepareFamily)
  const weights = families.reduce((sum, c) => sum + c.family.weight, 0)
  if (
    !Number.isFinite(weights) ||
    new Set(families.map((c) => c.family.id)).size !== families.length
  )
    throw new RangeError('Expected finite total weight and unique family IDs')
  const profile: MaterialProfile<Id> = Object.freeze({
    id,
    name,
    description,
    version,
    families: Object.freeze(families.map((c) => c.family)),
  })
  const meanDensityKgM3 = families.reduce(
    (sum, c) => sum + (c.family.weight / weights) * c.density.mean,
    0,
  )
  const key = [SAMPLER, id, version].join('.')
  function resolve(entry: EntryIdentity, realization = 0): ResolvedMaterial<Id> {
    if (!label(entry.id) || !Number.isSafeInteger(realization) || realization < 0)
      throw new RangeError('Expected an entry ID and a nonnegative material realization')
    // No profile version, family or flight model in these keys. A paired
    // comparison keeps its draws even when the recipe or solver changes.
    const quantile = (field: string) =>
      randomStream(physicalKey(entry), SAMPLER, realization, field)()
    let selected = families[0]!
    if (families.length > 1) {
      let offset = weights * quantile('family')
      for (const item of families) {
        selected = item
        offset -= item.family.weight
        if (offset < 0) break
      }
    }
    const { family, density, overrides } = selected
    const bulkDensityKgM3 =
      density.min === density.max ? density.min : density.at(quantile('bulkDensityKgM3'))
    let thermal = referenceMaterial
    let classical = referenceBody
    if (overrides.length || bulkDensityKgM3 !== referenceMaterial.bulkDensityKgM3) {
      const material = { ...referenceMaterial, bulkDensityKgM3 }
      let ablationS2M2 = referenceBody.ablationS2M2
      for (const { field, dist } of overrides) {
        const value = dist.at(quantile(field))
        if (field === 'ablationS2M2') ablationS2M2 = value
        else material[field] = value
      }
      thermal = Object.freeze(material)
      const { shapeFactor, dragCoefficient } = thermal
      classical = Object.freeze({ bulkDensityKgM3, shapeFactor, dragCoefficient, ablationS2M2 })
    }
    return Object.freeze({
      profileId: id,
      profileVersion: version,
      realization,
      familyId: family.id,
      familyName: family.name,
      familyProbability: family.weight / weights,
      densityMinKgM3: density.min,
      densityMaxKgM3: density.max,
      meanDensityKgM3,
      grainDensityKgM3: family.grainDensityKgM3,
      porosity: 1 - bulkDensityKgM3 / family.grainDensityKgM3,
      thermal,
      classical,
    })
  }
  return Object.freeze({ profile, meanDensityKgM3, key, resolve })
}

const triangular = (min: number, mode: number, max: number): Distribution => ({
  kind: 'triangular',
  min,
  mode,
  max,
})
const registry = {
  reference: prepareMaterialProfile({
    id: 'reference',
    name: '3D reference',
    version: 1,
    description: 'One uniform body at 2,000 kg/m³.',
    families: [
      {
        id: 'reference',
        name: 'Reference body',
        weight: 1,
        grainDensityKgM3: 3000,
        bulkDensityKgM3: { kind: 'constant', value: 2000 },
      },
    ],
  }),
  variable: prepareMaterialProfile({
    id: 'variable',
    name: 'Variable density',
    version: 1,
    description: 'Experimental · A triangular spread from 1,400 to 2,600 kg/m³.',
    families: [
      {
        id: 'aggregate',
        name: 'Aggregate',
        weight: 1,
        grainDensityKgM3: 3000,
        bulkDensityKgM3: triangular(1400, 2000, 2600),
      },
    ],
  }),
  mixture: prepareMaterialProfile({
    id: 'mixture',
    name: 'Experimental mixture',
    version: 1,
    description: 'Illustrative · Three material families with different densities.',
    families: [
      {
        id: 'porous',
        name: 'Porous aggregate',
        weight: 25,
        grainDensityKgM3: 3000,
        bulkDensityKgM3: triangular(800, 1150, 1500),
      },
      {
        id: 'intermediate',
        name: 'Intermediate aggregate',
        weight: 55,
        grainDensityKgM3: 3000,
        bulkDensityKgM3: triangular(1500, 1850, 2200),
      },
      {
        id: 'compact',
        name: 'Compact particle',
        weight: 20,
        grainDensityKgM3: 3000,
        bulkDensityKgM3: triangular(2200, 2600, 3000),
      },
    ],
  }),
} as const

export const materialProfiles: Readonly<Record<MaterialProfileId, MaterialProfile>> = Object.freeze(
  {
    reference: registry.reference.profile,
    variable: registry.variable.profile,
    mixture: registry.mixture.profile,
  },
)
function lookup(id: MaterialProfileId) {
  if (!Object.hasOwn(registry, id)) throw new RangeError('Unknown material profile')
  return registry[id]
}
export function profileKey(id: MaterialProfileId) {
  return lookup(id).key
}
export function resolveMaterial(
  entry: EntryIdentity,
  profile: MaterialProfileId = 'reference',
  realization = 0,
): ResolvedMaterial {
  return lookup(profile).resolve(entry, realization)
}
