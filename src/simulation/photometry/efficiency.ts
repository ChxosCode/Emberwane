// Keep the power scale and efficiency law together. A change of spectral
// response affects both. These records can cross a worker boundary.
interface Convention {
  readonly version: 1
  readonly bandpass: string
  readonly source: string | null
  readonly zeroMagnitudeW: number
}

interface Fixed extends Convention {
  readonly id: 'constant' | 'gmn'
  /** Dimensionless fraction of mechanical energy converted to optical light. */
  readonly efficiency: number
}

interface Camo extends Convention {
  readonly id: 'camo'
  readonly validity: {
    readonly minMassKg: number
    readonly maxMassKg: number
    readonly minSpeedMS: number
    readonly maxSpeedMS: number
  }
}

export type Photometry = Fixed | Camo

/** GMN's photometric mass convention used in the 2C comparison. */
export const gmnPhotometry: Fixed = Object.freeze({
  id: 'gmn',
  version: 1,
  bandpass: 'GMN reference (Sony EX-View HAD)',
  source: 'https://arxiv.org/pdf/2107.12335#page=13',
  efficiency: 0.007,
  zeroMagnitudeW: 1210,
})

/** An explicitly chosen optical fraction and zero point for sensitivity tests. */
export function constantPhotometry(
  efficiency: number,
  zeroMagnitudeW = gmnPhotometry.zeroMagnitudeW,
): Fixed {
  if (!(efficiency >= 0 && efficiency <= 1 && Number.isFinite(efficiency)))
    throw new RangeError('Expected a luminous efficiency fraction between 0 and 1')
  checkZeroPoint(zeroMagnitudeW)
  return Object.freeze({
    id: 'constant',
    version: 1,
    bandpass: 'User-defined optical reference',
    source: null,
    efficiency,
    zeroMagnitudeW,
  })
}

/** Vida et al. (2024), §3.1. Bounds span Table 1's measurements in each
 * coordinate. The speeds and masses are instantaneous along the track. */
export const camoPhotometry: Camo = Object.freeze({
  id: 'camo',
  version: 1,
  bandpass: 'CAMO image-intensified camera',
  source: 'https://arxiv.org/pdf/2310.12776#page=11',
  zeroMagnitudeW: 840,
  validity: Object.freeze({
    minMassKg: 1.7e-7,
    maxMassKg: 5.69e-5,
    minSpeedMS: 13030,
    maxSpeedMS: 68900,
  }),
})

function checkZeroPoint(watts: number) {
  if (!(watts > 0 && Number.isFinite(watts))) throw new RangeError('Invalid zero-magnitude power')
}

/** Absolute magnitude at 100 km. A dark sample has positive infinite magnitude. */
export function powerToMagnitude(opticalW: number, model: Photometry) {
  checkZeroPoint(model.zeroMagnitudeW)
  if (!(opticalW >= 0 && Number.isFinite(opticalW))) throw new RangeError('Invalid optical power')
  if (opticalW === 0) return Infinity
  if (opticalW === model.zeroMagnitudeW) return 0
  return 2.5 * (Math.log10(model.zeroMagnitudeW) - Math.log10(opticalW))
}

export function magnitudeToPower(absoluteMag: number, model: Photometry) {
  checkZeroPoint(model.zeroMagnitudeW)
  if (absoluteMag === Infinity) return 0
  const watts = model.zeroMagnitudeW * 10 ** (-0.4 * absoluteMag)
  if (!(watts > 0 && Number.isFinite(watts))) throw new RangeError('Unrepresentable magnitude')
  return watts
}

// Equation 3 uses natural logs, km/s and kg, and returns ln(percent).
// Taper below 1 km/s where the extrapolated cubic eventually diverges.
// This extension lies below the solver's default 2.5 km/s speed cutoff.
function camoFraction(massKg: number, speedMS: number) {
  const speedKmS = speedMS / 1000
  const x = Math.log(Math.max(1, speedKmS))
  const logMg = Math.log(massKg) + Math.log(1e6)
  const logPercent = -12.59 + 5.58 * x - 0.17 * x ** 3 - 1.21 * Math.tanh(0.2 * logMg)
  return (Math.exp(logPercent) / 100) * Math.min(1, speedKmS)
}

/** Optical power is a diagnostic of kinetic-energy loss. Evaluating this
 * function consumes no additional heat or mass from the physical state. */
export function opticalSample(
  model: Photometry,
  massKg: number,
  speedMS: number,
  dissipationW: number,
) {
  if (
    !(massKg > 0 && Number.isFinite(massKg)) ||
    !(speedMS >= 0 && Number.isFinite(speedMS)) ||
    !(dissipationW >= 0 && Number.isFinite(dissipationW))
  )
    throw new RangeError('Invalid mass, speed or mechanical power')

  let extrapolated = false
  let efficiency: number
  if (model.id === 'camo') {
    const domain = model.validity
    extrapolated =
      massKg < domain.minMassKg ||
      massKg > domain.maxMassKg ||
      speedMS < domain.minSpeedMS ||
      speedMS > domain.maxSpeedMS
    efficiency = camoFraction(massKg, speedMS)
  } else {
    efficiency = model.efficiency
  }
  if (!(efficiency >= 0 && efficiency <= 1)) throw new RangeError('Invalid luminous efficiency')
  const opticalW = efficiency * dissipationW
  return { efficiency, opticalW, absoluteMag: powerToMagnitude(opticalW, model), extrapolated }
}

export type OpticalSample = ReturnType<typeof opticalSample>
