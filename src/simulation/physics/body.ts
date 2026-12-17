/** Constant properties of one geometrically similar, nonfragmenting body. */
export interface Body {
  readonly bulkDensityKgM3: number
  /** Projected area divided by volume^(2/3). */
  readonly shapeFactor: number
  /** Meteor convention Γ, with no extra factor of 1/2 in drag. */
  readonly dragCoefficient: number
  readonly ablationS2M2: number
}

export const SPHERE_SHAPE = Math.cbrt((9 * Math.PI) / 16)

export function ablationFromS2Km2(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Invalid ablation coefficient')
  return value / 1_000_000
}

// Controlled reference case, independent of the empirical shower calibration.
export const referenceBody: Body = Object.freeze({
  bulkDensityKgM3: 2000,
  shapeFactor: SPHERE_SHAPE,
  dragCoefficient: 1,
  ablationS2M2: ablationFromS2Km2(0.01),
})

export type Aerodynamics = Omit<Body, 'ablationS2M2'>

function validateBody(body: Aerodynamics) {
  const { bulkDensityKgM3, shapeFactor, dragCoefficient } = body
  if (
    !(Number.isFinite(bulkDensityKgM3) && bulkDensityKgM3 > 0) ||
    !(Number.isFinite(shapeFactor) && shapeFactor > 0) ||
    !(Number.isFinite(dragCoefficient) && dragCoefficient >= 0)
  )
    throw new RangeError('Invalid meteoroid body parameters')
}

/** Volume-equivalent diameter, even for a nonspherical projected area. */
export function equivalentDiameterM(massKg: number, bulkDensityKgM3: number) {
  if (!(
    Number.isFinite(massKg) &&
    massKg > 0 &&
    Number.isFinite(bulkDensityKgM3) &&
    bulkDensityKgM3 > 0
  ))
    throw new RangeError('Expected positive mass and bulk density')
  const diameterM = Math.cbrt(6 / Math.PI) * Math.cbrt(massKg / bulkDensityKgM3)
  if (!(diameterM > 0 && Number.isFinite(diameterM)))
    throw new RangeError('Unrepresentable diameter')
  return diameterM
}

/** Shared momentum transfer. Each ablation law supplies its own mass loss. */
export function aerodynamicRates(
  body: Aerodynamics,
  massKg: number,
  speedMS: number,
  airDensityKgM3: number,
) {
  validateBody(body)
  if (!(
    Number.isFinite(massKg) &&
    massKg > 0 &&
    Number.isFinite(speedMS) &&
    speedMS >= 0 &&
    Number.isFinite(airDensityKgM3) &&
    airDensityKgM3 >= 0
  ))
    throw new RangeError('Invalid mass, speed or atmospheric density')
  const crossSectionM2 = body.shapeFactor * Math.cbrt(massKg / body.bulkDensityKgM3) ** 2
  const dragN = body.dragCoefficient * crossSectionM2 * airDensityKgM3 * speedMS ** 2
  const decelerationMS2 = dragN / massKg
  if (!(crossSectionM2 > 0 && Number.isFinite(crossSectionM2) && Number.isFinite(decelerationMS2)))
    throw new RangeError('Unrepresentable physical rates')
  return { crossSectionM2, dragN, decelerationMS2 }
}

export function mechanicalPower(dragN: number, speedMS: number, massLossKgS: number) {
  const watts = dragN * speedMS + 0.5 * speedMS ** 2 * massLossKgS
  if (!Number.isFinite(watts)) throw new RangeError('Unrepresentable mechanical power')
  return watts
}

/** Classical single-body drag and ablation. Both loss rates are positive
 * magnitudes. They enter the speed and mass equations with minus signs. */
export function classicalRates(
  body: Body,
  massKg: number,
  speedMS: number,
  airDensityKgM3: number,
) {
  if (!(Number.isFinite(body.ablationS2M2) && body.ablationS2M2 >= 0))
    throw new RangeError('Invalid ablation coefficient')
  const drag = aerodynamicRates(body, massKg, speedMS, airDensityKgM3)
  const massLossKgS = body.ablationS2M2 * drag.dragN * speedMS
  return {
    crossSectionM2: drag.crossSectionM2,
    dragN: drag.dragN,
    decelerationMS2: drag.decelerationMS2,
    massLossKgS,
    dissipationW: mechanicalPower(drag.dragN, speedMS, massLossKgS),
  }
}
