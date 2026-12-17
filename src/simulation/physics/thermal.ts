import { aerodynamicRates, mechanicalPower, SPHERE_SHAPE, type Aerodynamics } from './body'

const STEFAN_BOLTZMANN = 5.670374419e-8
const BOLTZMANN = 1.380649e-23
const ATOMIC_MASS_KG = 1.6605390666e-27

/** A single effective evaporating species. Coefficients are dimensionless
 * unless indicated. The classical mass-loss coefficient is deliberately absent. */
export interface ThermalMaterial extends Aerodynamics {
  readonly specificHeatJKgK: number
  readonly conductivityWMK: number
  readonly emissivity: number
  readonly heatTransfer: number
  readonly heatOfAblationJKg: number
  readonly referenceTemperatureK: number
  readonly referencePressurePa: number
  readonly molecularMassU: number
  readonly evaporationCoefficient: number
  readonly evaporatingAreaRatio: number
  readonly radiatingAreaRatio: number
}

// Vida et al. (2018), §2.1. The illustrative 6 MJ/kg is the rounded
// carbonaceous case from eq. 12. Conductivity is for the two-zone experiment.
export const referenceMaterial: ThermalMaterial = Object.freeze({
  bulkDensityKgM3: 2000,
  shapeFactor: SPHERE_SHAPE,
  dragCoefficient: 1,
  specificHeatJKgK: 1000,
  conductivityWMK: 1,
  emissivity: 0.9,
  heatTransfer: 0.5,
  heatOfAblationJKg: 6e6,
  referenceTemperatureK: 1850,
  referencePressurePa: 101325,
  molecularMassU: 36,
  evaporationCoefficient: 0.5,
  evaporatingAreaRatio: 1,
  radiatingAreaRatio: 4,
})

export type AblationLaw = 'evaporation' | 'threshold'
export interface ThermalSettings {
  readonly material: ThermalMaterial
  readonly law: AblationLaw
  readonly backgroundTemperatureK: number
  /** 1 means one effective temperature. A smaller value assigns this
   * fraction of remaining mass to an outer shell coupled to a cooler core. */
  readonly surfaceMassFraction: number
}

export function validateThermal({
  material: m,
  backgroundTemperatureK,
  surfaceMassFraction: f,
  law,
}: ThermalSettings) {
  const positive = [
    m.bulkDensityKgM3,
    m.shapeFactor,
    m.specificHeatJKgK,
    m.heatOfAblationJKg,
    m.referenceTemperatureK,
    m.referencePressurePa,
    m.molecularMassU,
    m.evaporatingAreaRatio,
    m.radiatingAreaRatio,
    f,
  ]
  const fractions = [m.heatTransfer, m.emissivity, m.evaporationCoefficient]
  if (
    positive.some((x) => !Number.isFinite(x) || x <= 0) ||
    fractions.some((x) => !Number.isFinite(x) || x < 0 || x > 1) ||
    !Number.isFinite(m.conductivityWMK) ||
    m.conductivityWMK < 0 ||
    f > 1 ||
    !Number.isFinite(m.dragCoefficient) ||
    m.heatTransfer > 2 * m.dragCoefficient ||
    !Number.isFinite(backgroundTemperatureK) ||
    backgroundTemperatureK < 0 ||
    (law !== 'evaporation' && law !== 'threshold')
  )
    throw new RangeError('Invalid thermal model parameters')
}

/** SI power transferred to the body and net outward thermal radiation.
 * Negative net radiation means a warmer background supplies energy. */
export function heatBalance(
  m: ThermalMaterial,
  areaM2: number,
  speedMS: number,
  densityKgM3: number,
  temperatureK: number,
  backgroundK: number,
) {
  const radiatingAreaM2 = m.radiatingAreaRatio * areaM2
  const heatingW = 0.5 * m.heatTransfer * areaM2 * densityKgM3 * speedMS ** 3
  const radiationW =
    m.emissivity * STEFAN_BOLTZMANN * radiatingAreaM2 * (temperatureK ** 4 - backgroundK ** 4)
  return { radiatingAreaM2, heatingW, radiationW }
}

/** Clausius–Clapeyron + Knudsen–Langmuir in free molecular flow (zero
 * return pressure). Combining the logarithms avoids large cancelling exponents. */
export function evaporationFlux(m: ThermalMaterial, temperatureK: number) {
  if (!(temperatureK > 0 && Number.isFinite(temperatureK)))
    throw new RangeError('Invalid temperature')
  if (!m.evaporationCoefficient) return 0
  const mu = m.molecularMassU * ATOMIC_MASS_KG
  const logPressure =
    Math.log(m.referencePressurePa) +
    ((m.heatOfAblationJKg * mu) / BOLTZMANN) * (1 / m.referenceTemperatureK - 1 / temperatureK)
  const logFlux =
    logPressure +
    Math.log(m.evaporationCoefficient) +
    0.5 * (Math.log(mu / (2 * Math.PI * BOLTZMANN)) - Math.log(temperatureK))
  // Exponentially negligible evaporation rounds to zero in cold air.
  const flux = Math.exp(logFlux)
  if (!Number.isFinite(flux)) throw new RangeError('Unrepresentable evaporation rate')
  return flux
}

export interface ThermalPoint {
  readonly massKg: number
  readonly speedMS: number
  readonly temperatureK: number
  readonly coreTemperatureK: number
}

/** The threshold solver splits at the first boiling point. Its pre-boiling
 * trial must use the cold branch even for RK stages beyond the crossing. */
export function thermalRates(
  config: ThermalSettings,
  state: ThermalPoint,
  airDensityKgM3: number,
  preBoiling = false,
) {
  const { material: m, law, surfaceMassFraction: f } = config
  const { massKg, speedMS, temperatureK: t, coreTemperatureK: tc } = state
  const drag = aerodynamicRates(m, massKg, speedMS, airDensityKgM3)
  const area = drag.crossSectionM2
  const balance = heatBalance(m, area, speedMS, airDensityKgM3, t, config.backgroundTemperatureK)
  const evaporatingAreaM2 = m.evaporatingAreaRatio * area
  const capacity = massKg * m.specificHeatJKgK
  // Conduction across the internal sphere, using half a radius for the
  // separation of zone centers. The core recedes as the body shrinks.
  const radius = f === 1 ? 0 : Math.cbrt((3 * massKg) / (4 * Math.PI * m.bulkDensityKgM3))
  const conductance = f === 1 ? 0 : 8 * Math.PI * m.conductivityWMK * radius * Math.cbrt(1 - f) ** 2
  const conductionW = conductance * (t - tc)
  const availableW = balance.heatingW - balance.radiationW - conductionW
  // Material moving from the core into the shell also needs to be heated.
  const replacementJKg = (1 - f) * m.specificHeatJKgK * (t - tc)
  const cost = m.heatOfAblationJKg + replacementJKg
  const plateau =
    law === 'threshold' && !preBoiling && t >= m.referenceTemperatureK && availableW > 0
  const massLossKgS =
    law === 'evaporation'
      ? evaporatingAreaM2 * evaporationFlux(m, t)
      : plateau
        ? availableW / cost
        : 0
  const ablationW = m.heatOfAblationJKg * massLossKgS
  const temperatureKS = plateau ? 0 : (availableW - cost * massLossKgS) / (f * capacity)
  const coreTemperatureKS = f === 1 ? temperatureKS : conductionW / ((1 - f) * capacity)
  const dissipationW = mechanicalPower(drag.dragN, speedMS, massLossKgS)
  // Bound the local thermal relaxation rate, including the steep vapor
  // pressure slope even when heating almost exactly balances cooling.
  const vaporSlope =
    law === 'evaporation'
      ? Math.abs(
          (m.heatOfAblationJKg * m.molecularMassU * ATOMIC_MASS_KG) / (BOLTZMANN * t * t) - 0.5 / t,
        )
      : 0
  const coolingSlope = 4 * m.emissivity * STEFAN_BOLTZMANN * balance.radiatingAreaM2 * t ** 3
  const relaxationPerS =
    (coolingSlope +
      Math.abs(cost) * massLossKgS * vaporSlope +
      conductance +
      (1 - f) * m.specificHeatJKgK * massLossKgS) /
      (f * capacity) +
    (f === 1 ? 0 : conductance / ((1 - f) * capacity))
  if (!(
    massLossKgS >= 0 &&
    Number.isFinite(temperatureKS) &&
    Number.isFinite(coreTemperatureKS) &&
    Number.isFinite(relaxationPerS)
  ))
    throw new RangeError('Unrepresentable thermal rates')
  return {
    crossSectionM2: drag.crossSectionM2,
    dragN: drag.dragN,
    decelerationMS2: drag.decelerationMS2,
    radiatingAreaM2: balance.radiatingAreaM2,
    heatingW: balance.heatingW,
    radiationW: balance.radiationW,
    evaporatingAreaM2,
    conductionW,
    ablationW,
    temperatureKS,
    coreTemperatureKS,
    massLossKgS,
    dissipationW,
    relaxationPerS,
  }
}
