import type { FragmentSettings } from '../fragmentation/types'
import { systemTrace } from '../fragmentation/system'
import type { Entry } from '../arrivals'
import { profileKey, resolveMaterial, type MaterialProfileId } from '../materials'
import { analyzeLight, gmnPhotometry, type LightPoint } from '../photometry'
import { solveClassicalMotion } from '../physics/solver'
import { solveThermalMotion } from '../physics/thermalSolver'
import { motionStride, type MotionTrace } from './types'

/** Record only elapsed seconds, distance, air-relative speed and optical
 * power. Never allocate a diagnostic trace for the background population. */
export function solveMotion(
  entry: Entry,
  model: MotionTrace['model'],
  profile: MaterialProfileId = 'reference',
  realization = 0,
  breakup?: FragmentSettings,
): MotionTrace {
  if (model !== 'classical' && model !== 'thermal') throw new RangeError('Unknown sky solver')
  const material = resolveMaterial(entry, profile, realization)
  const photometry = gmnPhotometry
  const materialKey = profileKey(material.profileId) + ':' + material.realization
  if (breakup) {
    if (model !== 'thermal') throw new RangeError('Fragmentation requires the thermal model')
    const grouped = systemTrace(
      entry,
      material.thermal,
      material.grainDensityKgM3,
      breakup,
      photometry,
      true,
    )
    return {
      entry,
      model,
      materialKey,
      photometry,
      knots: grouped.knots,
      layout: grouped.layout,
      light: grouped.light,
      termination: grouped.termination,
      terminalMassKg: grouped.layout.budget.residualKg,
    }
  }
  let buffer = new Float64Array(motionStride * 2048)
  let used = 0
  function record(seconds: number, distanceM: number, speedMS: number, opticalW: number) {
    if (used === buffer.length) {
      const larger = new Float64Array(buffer.length * 2)
      larger.set(buffer)
      buffer = larger
    }
    buffer[used++] = seconds
    buffer[used++] = distanceM
    buffer[used++] = speedMS
    buffer[used++] = opticalW
  }

  if (model === 'thermal') {
    const result = solveThermalMotion(entry, record, material.thermal)
    return { entry, model, materialKey, photometry, knots: buffer.slice(0, used), ...result }
  }

  const points: LightPoint[] = []
  let initialJ = 0
  const result = solveClassicalMotion(
    entry,
    (s, elapsedS, rates) => {
      const kineticJ = 0.5 * s.massKg * s.speedMS ** 2
      if (elapsedS === 0) initialJ = kineticJ
      const opticalW = rates.dissipationW * photometry.efficiency
      record(elapsedS, s.distanceM, s.speedMS, opticalW)
      points.push({
        elapsedS,
        altitudeM: rates.altitudeM,
        opticalW,
        opticalJ: (initialJ - kineticJ) * photometry.efficiency,
      })
    },
    material.classical,
  )
  return {
    entry,
    model,
    materialKey,
    photometry,
    knots: buffer.slice(0, used),
    termination: result.termination,
    terminalMassKg: result.final.massKg,
    light: analyzeLight(points, photometry, 6.5),
  }
}
