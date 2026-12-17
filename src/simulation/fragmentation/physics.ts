import { constantPhotometry, gmnPhotometry } from '../photometry'
import { entryPath, type EntryInput } from '../physics/path'
import { referenceLimits } from '../physics/propagate'
import { validateThermal, type ThermalMaterial, type ThermalSettings } from '../physics/thermal'
import type { Phase } from '../physics/thermalStep'
import { thermalSegment, T0, type SegmentState } from './segment'
import { grainGroups } from './grains'
import { triggerLabels } from './settings'
import type {
  BranchEnd,
  BranchKind,
  FragmentEvent,
  FragmentSettings,
  PhysicalBranch,
  PhysicalSystem,
} from './types'

export interface FragmentOptions {
  readonly stepS?: number
  readonly efficiency?: number
  readonly grainDensityKgM3?: number
}

export function validateFragmentation(s: FragmentSettings) {
  const count = (n: number, limit: number) => Number.isInteger(n) && n >= 1 && n <= limit
  const between = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi
  if (
    !['split', 'dust', 'erosion', 'combined'].includes(s.mode) ||
    !Object.hasOwn(triggerLabels, s.trigger) ||
    !between(s.threshold, 0, triggerLabels[s.trigger].max) ||
    !count(s.count, 64) ||
    !count(s.batches, 32) ||
    !count(s.bins, 32) ||
    ((s.mode === 'erosion' || s.mode === 'combined') && s.bins * s.batches > 256) ||
    !between(s.fraction, 0, 1) ||
    s.fraction < Number.EPSILON ||
    !between(s.dustFraction, 0, 1) ||
    !between(s.minDiameterUm, 1, 1000) ||
    !between(s.maxDiameterUm, s.minDiameterUm, 1000) ||
    !between(s.index, 0.1, 4) ||
    !between(s.erosion, 0, 100)
  )
    throw new RangeError('Invalid fragment, erosion or grain parameters')
}

/** Thermally evolving collinear solids. One root ray and a common clock,
 * independent of the display, the exposure shutter and observer position. */
export function fragmentFlight(
  entry: EntryInput,
  material: ThermalMaterial,
  settings: FragmentSettings,
  options: FragmentOptions = {},
): PhysicalSystem {
  validateFragmentation(settings)
  const {
    stepS = referenceLimits.stepS,
    efficiency = gmnPhotometry.efficiency,
    grainDensityKgM3 = 3000,
  } = options
  if (!(
    Number.isFinite(stepS) &&
    stepS > 0 &&
    stepS <= referenceLimits.stepS &&
    Number.isFinite(grainDensityKgM3) &&
    grainDensityKgM3 > 0
  ))
    throw new RangeError('Invalid fragment solver options')
  const photometry = constantPhotometry(efficiency)
  const config: ThermalSettings = {
    material,
    backgroundTemperatureK: T0,
    law: 'evaporation',
    surfaceMassFraction: 1,
  }
  const dust: ThermalSettings = {
    ...config,
    material: { ...material, bulkDensityKgM3: grainDensityKgM3 },
  }
  validateThermal(config)
  validateThermal(dust)
  const path = entryPath(entry)
  const branches: PhysicalBranch[] = []
  const events: FragmentEvent[] = []
  const budget = {
    initialKg: path.massKg,
    initialJ: 0.5 * path.massKg * path.speedMS ** 2,
    residualKg: 0,
    residualJ: 0,
    opticalJ: 0,
    vaporizedKg: 0,
    thermalResidualJ: 0,
  }
  const work = { steps: 0 }

  function body(
    kind: BranchKind,
    id: string,
    parentId: string | null,
    birthS: number,
    initial: Phase,
    multiplicity = 1,
  ) {
    const physical = kind === 'grain' ? dust : config
    const m = physical.material
    const cp = m.specificHeatJKgK
    const segment = thermalSegment(kind, path, physical, photometry, initial, birthS, stepS, work)
    const { integrate, pressure } = segment

    function finish(termination: BranchEnd) {
      const { massKg, speedMS, temperatureK, heatingJ, radiationJ, carriedJ, opticalJ } =
        segment.state
      const removed = initial.massKg - massKg
      const sensible =
        cp * (massKg * (temperatureK - T0) - initial.massKg * (initial.temperatureK - T0))
      const residual = heatingJ - radiationJ - m.heatOfAblationJKg * removed - sensible - carriedJ
      budget.thermalResidualJ += residual * multiplicity
      budget.opticalJ += opticalJ * multiplicity
      budget.vaporizedKg += removed * multiplicity
      if (termination !== 'split' && termination !== 'release') {
        budget.residualKg += massKg * multiplicity
        budget.residualJ += 0.5 * massKg * speedMS ** 2 * multiplicity
      }
      branches.push({
        id,
        parentId,
        kind,
        multiplicity,
        termination,
        densityKgM3: m.bulkDensityKgM3,
        knots: segment.takeKnots(),
      })
    }
    function complete() {
      const end = integrate()
      if (end === 'transition') throw new Error('Unexpected terminal transition')
      finish(end)
    }

    function transfer(kind: BranchKind, suffix: string, massKg: number, weight = 1) {
      // Inherit the exact state at the accepted event. Start the new
      // segment's energy counters at zero, with no artificial impulse.
      const { elapsedS, state } = segment
      return body(
        kind,
        entry.id + '/' + suffix,
        id,
        elapsedS,
        {
          distanceM: state.distanceM,
          speedMS: state.speedMS,
          massKg,
          temperatureK: state.temperatureK,
          coreTemperatureK: state.coreTemperatureK,
        },
        weight,
      )
    }
    function event(kind: FragmentEvent['kind'], releasedKg: number) {
      events.push({
        kind,
        elapsedS: segment.elapsedS,
        altitudeM: segment.altitudeM,
        pressurePa: pressure(segment.state),
        parentId: id,
        releasedKg,
      })
    }
    function release(kg: number) {
      const groups = grainGroups(
        kg,
        grainDensityKgM3,
        settings.minDiameterUm,
        settings.maxDiameterUm,
        settings.index,
        settings.bins,
      )
      for (const [i, grain] of groups.entries())
        transfer(
          'grain',
          'dust/' + (events.length - 1) + '/' + i,
          grain.massKg,
          grain.multiplicity,
        ).complete()
    }

    return {
      integrate,
      finish,
      complete,
      event,
      transfer,
      release,
      pressure,
      get state() {
        return segment.state
      },
    }
  }

  const parent = body('parent', entry.id + '/body', null, 0, {
    massKg: path.massKg,
    speedMS: path.speedMS,
    distanceM: 0,
    temperatureK: T0,
    coreTemperatureK: T0,
  })
  const { trigger, threshold, mode, fraction, count, dustFraction, erosion, batches } = settings
  function crossed(p: SegmentState) {
    switch (trigger) {
      case 'temperature':
        return p.temperatureK >= threshold
      case 'pressure':
        return parent.pressure(p) >= threshold * 1000
      case 'altitude':
        return path.altitudeAt(p.distanceM) <= threshold * 1000
      case 'heating':
        return (p.integral ?? 0) >= threshold * 1e6
      case 'mass':
        return p.massKg <= path.massKg * (threshold / 100)
      case 'time':
        return false
    }
  }

  function erode(solid: ReturnType<typeof body>, capacity: number) {
    if (erosion === 0 || capacity <= 0) {
      solid.complete()
      return
    }
    // Erosion is operator-split in drag-work quanta. Between packets
    // only ablation spends latent heat. Smaller instantaneous reserves
    // reduce the packet size so a late release cannot overdraw the solid.
    const perJ = erosion / 1e6
    solid.event('erosion', 0)
    for (let left = batches; left > 0; left--) {
      const amount = (p: SegmentState) => Math.min(capacity, p.massKg) / left
      const end = solid.integrate((p) => perJ * (p.integral ?? 0) >= amount(p), undefined, 'drag')
      if (end !== 'transition') {
        solid.finish(end)
        return
      }
      const kg = amount(solid.state)
      const retained = solid.state.massKg - kg
      solid.event('erosion', kg)
      solid.finish('release')
      solid.release(kg)
      if (!(retained > 0)) return
      capacity -= kg
      solid = solid.transfer('remnant', 'remnant/' + (events.length - 1), retained)
    }
    solid.complete()
  }

  const split = mode === 'split' || mode === 'combined'
  const macroShare = mode === 'combined' ? 1 - dustFraction : 1
  const noEffect =
    (mode === 'split' && count === 1 && fraction === 1) ||
    (mode === 'erosion' && erosion === 0) ||
    (mode === 'combined' && macroShare === 0 && erosion === 0)
  if (noEffect) parent.complete()
  else {
    const end =
      trigger === 'time'
        ? parent.integrate(undefined, threshold)
        : parent.integrate(crossed, undefined, trigger === 'heating' ? 'incident' : undefined)
    if (end !== 'transition') parent.finish(end)
    else {
      const kg = parent.state.massKg * fraction
      if (mode === 'erosion' || (mode === 'combined' && macroShare === 0)) erode(parent, kg)
      else {
        const released = kg * macroShare
        const retained = parent.state.massKg - released
        parent.event(split ? 'split' : 'dust', released)
        parent.finish(split ? 'split' : 'release')
        if (split) parent.transfer('fragment', 'fragment', released / count, count).complete()
        else parent.release(released)
        if (retained > 0)
          erode(
            parent.transfer('remnant', 'remnant/0', retained),
            mode === 'combined' ? kg * dustFraction : 0,
          )
      }
    }
  }
  return { branches, events, budget }
}
