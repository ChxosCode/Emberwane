import { describe, expect, it } from 'vitest'
import { WGS84 } from '../../astronomy/earth'
import { ENTRY_KM } from '../arrivals'
import { exponentialAtmosphere } from '../atmosphere'
import { analyzeLight, constantPhotometry, camoPhotometry, gmnPhotometry } from '../photometry'
import {
  referenceMaterial as material,
  solveThermal,
  solveEntry,
  type EntryInput,
  type ThermalState,
} from './index'
import { evaporationFlux, heatBalance, thermalRates } from './thermal'

const entry: EntryInput = {
  id: 'test',
  utcMs: 0,
  massMg: 1,
  positionEcefKm: { x: WGS84.equatorialRadiusKm + ENTRY_KM, y: 0, z: 0 },
  velocityEcefKmS: { x: -35.6, y: 0, z: 0 },
}
const atmosphere = exponentialAtmosphere(5.6e-7, 6000, 100000)
const vacuum = exponentialAtmosphere(0, 6000)
const inert = { ...material, evaporationCoefficient: 0 }
const steadyAir = { densityAt: () => 1e-6 }

describe('Thermal balance', () => {
  it('uses the projected, radiating and evaporating areas independently', () => {
    const a = heatBalance(material, 1e-4, 30000, 1e-5, 1000, 0)
    const b = heatBalance(material, 1e-4, 60000, 1e-5, 2000, 0)
    expect(a.heatingW).toBeCloseTo(6750, 9)
    expect(a.radiatingAreaM2).toBe(4e-4)
    expect(a.radiationW).toBeCloseTo(0.9 * 4e-4 * 5.670374419e-8 * 1e12, 10)
    expect(b.heatingW / a.heatingW).toBeCloseTo(8, 12)
    expect(b.radiationW / a.radiationW).toBeCloseTo(16, 12)
    const initialTemperatureK = 1400
    const base = solveThermal(entry, { initialTemperatureK, maxSteps: 1 }).initial
    const wider = solveThermal(entry, {
      initialTemperatureK,
      maxSteps: 1,
      material: { ...material, evaporatingAreaRatio: 2 },
    }).initial
    expect(wider.massLossKgS).toBe(2 * base.massLossKgS)
    expect(wider.heatingW).toBe(base.heatingW)
    expect(wider.radiationW).toBe(base.radiationW)
  })
  it('matches the pressure reference, rises with temperature and handles cold underflow', () => {
    const j = evaporationFlux(material, 1850)
    const mu = 36 * 1.6605390666e-27
    expect(j).toBeCloseTo(101325 * 0.5 * Math.sqrt(mu / (2 * Math.PI * 1.380649e-23 * 1850)), 10)
    expect(evaporationFlux(material, 1800)).toBeLessThan(j)
    expect(evaporationFlux(material, 1900)).toBeGreaterThan(j)
    expect(evaporationFlux(material, 10)).toBe(0)
    expect(evaporationFlux(inert, 2000)).toBe(0)
  })
  it('balances constant heating at the analytic radiative equilibrium temperature', () => {
    const speedMS = 30000
    const rho = 1e-6
    const model = {
      law: 'evaporation' as const,
      material: inert,
      surfaceMassFraction: 1,
      backgroundTemperatureK: 280,
    }
    const temperatureK =
      (280 ** 4 +
        (0.5 * inert.heatTransfer * rho * speedMS ** 3) /
          (4 * inert.emissivity * 5.670374419e-8)) **
      0.25
    const r = thermalRates(
      model,
      { speedMS, massKg: 1e-6, temperatureK, coreTemperatureK: temperatureK },
      rho,
    )
    expect(r.temperatureKS).toBeCloseTo(0, 8)
    expect(r.heatingW).toBeCloseTo(r.radiationW, 10)
  })
  it('matches analytic heating from drag without radiation or evaporation', () => {
    const { initial, final } = solveThermal(entry, {
      material: { ...inert, emissivity: 0 },
      atmosphere: steadyAir,
      maxTimeS: 0.2,
    })
    const added =
      (material.heatTransfer / (4 * material.dragCoefficient * material.specificHeatJKgK)) *
      (initial.speedMS ** 2 - final.speedMS ** 2)
    expect(final.temperatureK).toBeCloseTo(280 + added, 7)
    expect(final.massKg).toBe(initial.massKg)
    expect(final.sensibleJ).toBeCloseTo(final.heatingJ, 10)
  })
  it('heats linearly in time under constant imposed power', () => {
    // At constant mass, rho(x) = rho(0)/(1 - 3 B x) keeps rho v³ fixed
    // along the vertical chord even as drag slows the body.
    const area = Math.PI * Math.cbrt(3e-6 / (4 * Math.PI * material.bulkDensityKgM3)) ** 2
    const B = (material.dragCoefficient * area * 1e-6) / 1e-6
    const r = solveThermal(entry, {
      material: { ...inert, emissivity: 0 },
      maxTimeS: 0.15,
      atmosphere: { densityAt: (z) => 1e-6 / (1 - 3 * B * (120000 - z)) },
    })
    const watts = 0.5 * material.heatTransfer * area * 1e-6 * 35600 ** 3
    expect(r.initial.heatingW).toBeCloseTo(watts, 10)
    expect(r.final.heatingW).toBeCloseTo(watts, 10)
    expect(r.final.temperatureK).toBeCloseTo(
      280 + (watts * 0.15) / (1e-6 * material.specificHeatJKgK),
      8,
    )
    expect(r.heatingOnset?.elapsedS).toBe(0)
  })
  it('matches T⁻³ cooling to a cold background, with no kinetic loss or optical light', () => {
    const { initial, final, light, heatingOnset } = solveThermal(entry, {
      material: inert,
      atmosphere: vacuum,
      backgroundTemperatureK: 0,
      initialTemperatureK: 1800,
      maxTimeS: 0.5,
    })
    const k =
      (inert.emissivity * 5.670374419e-8 * initial.radiatingAreaM2) /
      (initial.massKg * inert.specificHeatJKgK)
    expect(final.temperatureK).toBeCloseTo((1800 ** -3 + 3 * k * 0.5) ** (-1 / 3), 8)
    expect(final.radiationJ).toBeCloseTo(-final.sensibleJ, 10)
    expect(light.peak).toBeNull()
    expect(light.opticalJ).toBe(0)
    expect(heatingOnset).toBeNull()
  })
  it('cools toward a finite background without crossing it and accepts net inward radiation', () => {
    for (const initialTemperatureK of [200, 1600]) {
      const { final } = solveThermal(entry, {
        material: inert,
        atmosphere: vacuum,
        backgroundTemperatureK: 1000,
        initialTemperatureK,
        maxTimeS: 1,
      })
      expect(final.temperatureK).toBeGreaterThan(Math.min(1000, initialTemperatureK))
      expect(final.temperatureK).toBeLessThan(Math.max(1000, initialTemperatureK))
      expect(Math.sign(final.radiationJ)).toBe(Math.sign(initialTemperatureK - 1000))
    }
  })
})

describe('Boiling threshold control', () => {
  it('resolves the jump in optical power at the exact heating transition', () => {
    const samples: ThermalState[] = []
    const result = solveThermal(entry, {
      onSample: (s) => samples.push(s),
      atmosphere: steadyAir,
      law: 'threshold',
      material: { ...material, emissivity: 0 },
      maxTimeS: 1.5,
      stepS: 0.006,
    })
    const { initial, final, evaporationOnset, light, peakTemperature } = result
    const boiling = material.referenceTemperatureK
    const speed = Math.sqrt(
      initial.speedMS ** 2 -
        (4 * material.dragCoefficient * material.specificHeatJKgK * (boiling - 280)) /
          material.heatTransfer,
    )
    const time =
      ((1 / speed - 1 / initial.speedMS) * initial.massKg) /
      (initial.crossSectionM2 * material.dragCoefficient * 1e-6)
    expect(evaporationOnset!.elapsedS).toBeCloseTo(time, 9)
    expect(light.intervals[0]!.startS).toBeCloseTo(time, 9)
    expect(light.halfMaximum!.startS).toBeCloseTo(time, 9)
    expect(analyzeLight(samples, gmnPhotometry, 6.5)).toEqual(light)
    expect(peakTemperature.massKg).toBe(initial.massKg)
    expect(final.temperatureK).toBe(boiling)
    expect(final.massKg).toBeLessThan(initial.massKg)
    expect(final.thermalResidualJ).toBeCloseTo(0, 9)
  })
  it('reduces to the original single-body solution when all heating goes to removal', () => {
    const a = solveEntry(entry, { atmosphere })
    const b = solveThermal(entry, {
      law: 'threshold',
      initialTemperatureK: 1850,
      atmosphere,
      material: { ...material, emissivity: 0, heatOfAblationJKg: 25e6 },
    })
    expect(b.termination).toBe(a.termination)
    expect(b.final.elapsedS).toBeCloseTo(a.final.elapsedS, 10)
    expect(b.final.massKg / a.final.massKg).toBeCloseTo(1, 10)
    expect(b.final.heatingJ).toBeCloseTo(b.final.ablationJ, 8)
    expect(b.final.temperatureK).toBe(1850)
  })
})

describe('Independent speed-domain reference from docs/reference-thermal.py', () => {
  // Values at selected instantaneous speeds. Relative tolerances matter for
  // tiny surviving masses. Absolute tolerances alone would miss large errors.
  it.each([
    [
      35500, 0.583545327216, 99240.7800419, 9.99940692263e-7, 1152.0081739, 0.888747098988,
      0.0163858367459, 0.178142135463, 0.0251465990153,
    ],
    [
      35400, 0.697776136494, 95190.642931, 9.31183095401e-7, 1538.31677342, 1.75554997434,
      0.0871853807973, 6.55941584375, 0.351535072584,
    ],
    [
      35000, 0.872052228926, 89049.4085156, 5.44695292551e-7, 1647.71257563, 4.30197804099,
      0.2313864138, 13.2562586761, 2.10037893319,
    ],
    [
      33000, 1.06256232704, 82514.6831964, 3.5144706745e-8, 1757.13894549, 7.48485483511,
      0.326692184849, 4.91694370836, 4.30180595024,
    ],
    [
      26000, 1.1412733907, 80076.5880134, 7.71749116135e-12, 1719.78455582, 7.70024863164,
      0.331082264084, 0.00836064573006, 4.43574174042,
    ],
  ])(
    'matches coupled thermal states at %i m/s',
    (minSpeedMS, t, h, mass, temp, heat, rad, power, energy) => {
      const { final: s, termination } = solveThermal(entry, { atmosphere, minSpeedMS })
      expect(termination).toBe('speed-limit')
      expect(s.elapsedS).toBeCloseTo(t, 8)
      expect(s.altitudeM).toBeCloseTo(h, 4)
      expect(s.massKg / mass).toBeCloseTo(1, 7)
      expect(s.temperatureK).toBeCloseTo(temp, 4)
      expect(s.heatingJ / heat).toBeCloseTo(1, 7)
      expect(s.radiationJ / rad).toBeCloseTo(1, 7)
      expect(s.opticalW / power).toBeCloseTo(1, 6)
      expect(s.opticalJ / energy).toBeCloseTo(1, 7)
    },
  )
  it('resolves separate peaks, optical intervals and the remaining mass cutoff', () => {
    const {
      light,
      peakDissipation,
      peakTemperature,
      peakMassLoss,
      final,
      termination,
      evaporationOnset,
    } = solveThermal(entry, { atmosphere })
    expect(termination).toBe('mass-limit')
    expect(final.elapsedS).toBeCloseTo(1.14511133915, 8)
    expect(final.temperatureK).toBeCloseTo(1693.087445, 4)
    expect(final.speedMS).toBeCloseTo(23984.7269782, 3)
    expect(final.massKg).toBe(1e-12)
    expect(light.peak!.elapsedS).toBeCloseTo(0.918315571175, 5)
    expect(light.peak!.altitudeM).toBeCloseTo(87434.981, 1)
    expect(light.peak!.opticalW).toBeCloseTo(13.9079069558, 5)
    expect(peakMassLoss.elapsedS).toBeCloseTo(0.924711431284, 3)
    expect(peakDissipation.elapsedS).toBeCloseTo(0.918315571175, 3)
    expect(peakTemperature.elapsedS).toBeCloseTo(1.10105818, 3)
    expect(peakTemperature.temperatureK).toBeCloseTo(1766.40969, 3)
    expect(light.halfMaximum!.startS).toBeCloseTo(0.70778984, 5)
    expect(light.halfMaximum!.endS).toBeCloseTo(1.04356998, 5)
    expect(light.fwhmS).toBeCloseTo(0.33578014, 5)
    expect(light.energy05S).toBeCloseTo(0.67650126, 6)
    expect(light.energy95S).toBeCloseTo(1.0472572, 6)
    expect(light.opticalJ).toBeCloseTo(4.43575798657, 8)
    expect(evaporationOnset!.elapsedS).toBeLessThan(light.peak!.elapsedS)
    expect(light.intervals[0]!.endS).toBeLessThan(final.elapsedS)
  })
})

describe('Independent light and thermal budgets', () => {
  it('preserves the physical solution under changes of optical convention and thresholds', () => {
    const normal = solveThermal(entry)
    const dark = solveThermal(entry, {
      photometry: constantPhotometry(0),
      thresholdMag: -12,
      evaporationOnsetKgS: 1,
    })
    const variable = solveThermal(entry, { photometry: camoPhotometry })
    expect(dark.light.peak).toBeNull()
    expect(dark.light.intervals).toEqual([])
    expect(dark.light.opticalJ).toBe(0)
    expect(dark.final.absoluteMag).toBe(Infinity)
    expect(dark.evaporationOnset).toBeNull()
    expect(variable.light.opticalJ).not.toBe(normal.light.opticalJ)
    expect(variable.final.usedExtrapolation).toBe(true)
    for (const r of [dark, variable]) {
      expect(r.steps).toBe(normal.steps)
      expect(r.termination).toBe(normal.termination)
      for (const k of [
        'elapsedS',
        'massKg',
        'speedMS',
        'altitudeM',
        'temperatureK',
        'kineticJ',
        'heatingJ',
      ] as const)
        expect(r.final[k]).toBe(normal.final[k])
    }
    const stopped = solveThermal(
      { ...entry, massMg: 100 },
      { minSpeedMS: 36000, photometry: camoPhotometry },
    )
    expect(stopped.steps).toBe(0)
    expect(stopped.final.usedExtrapolation).toBe(true)
    expect(stopped.light.opticalJ).toBe(0)
  })
  it('closes both budgets and reports only accepted immutable samples on replay', () => {
    const samples: ThermalState[] = []
    const solution = solveThermal(entry, { onSample: (s) => samples.push(s) })
    expect(samples.length).toBe(solution.steps + 1)
    expect(samples[0]).toBe(solution.initial)
    expect(samples.at(-1)).toBe(solution.final)
    expect(Object.isFrozen(samples[2])).toBe(true)
    expect(Object.isFrozen(samples[2]?.velocityEcefMS)).toBe(true)
    expect(solveThermal(entry)).toEqual(solution)
    let heatError = 0,
      opticalError = 0,
      integral = 0
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1]!,
        b = samples[i]!
      if (!(
        a.elapsedS < b.elapsedS &&
        a.distanceM < b.distanceM &&
        a.kineticJ >= b.kineticJ &&
        a.massKg >= b.massKg &&
        b.massKg > 0 &&
        b.temperatureK > 0 &&
        b.temperatureK === b.coreTemperatureK &&
        b.opticalJ >= a.opticalJ &&
        b.opticalW >= 0 &&
        Number.isFinite(b.absoluteMag)
      ))
        throw new Error('Unphysical or unordered thermal sample')
      heatError = Math.max(heatError, Math.abs(b.thermalResidualJ))
      opticalError = Math.max(
        opticalError,
        Math.abs(b.opticalJ - gmnPhotometry.efficiency * (solution.initial.kineticJ - b.kineticJ)),
      )
      integral += ((a.opticalW + b.opticalW) / 2) * (b.elapsedS - a.elapsedS)
    }
    expect(heatError / solution.final.heatingJ).toBeLessThan(1e-7)
    expect(opticalError).toBeLessThan(1e-10)
    expect(integral / solution.light.opticalJ).toBeCloseTo(1, 4)
  })
  it('uses instantaneous CAMO efficiencies throughout the flight, including the stiff tail', () => {
    const samples: ThermalState[] = []
    const variable = solveThermal(entry, {
      atmosphere,
      photometry: camoPhotometry,
      onSample: (s) => samples.push(s),
    })
    const finer = solveThermal(entry, { atmosphere, photometry: camoPhotometry, stepS: 0.0005 })
    let integrated = 0
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1]!,
        b = samples[i]!
      integrated += ((a.opticalW + b.opticalW) / 2) * (b.elapsedS - a.elapsedS)
    }
    expect(variable.final.opticalJ).toBeCloseTo(finer.final.opticalJ, 6)
    expect(variable.final.opticalJ).toBeCloseTo(integrated, 4)
    expect(variable.final.opticalJ).not.toBeCloseTo(
      variable.initial.efficiency * variable.dissipatedJ,
      2,
    )
    expect(variable.final.efficiency).not.toEqual(variable.initial.efficiency)
    expect(variable.light.peak!.elapsedS).toBeCloseTo(finer.light.peak!.elapsedS, 4)
  })
  it('resolves a cooling excursion at the boiling point without overshooting on reheating', () => {
    const r = solveThermal(entry, {
      law: 'threshold',
      initialTemperatureK: 1850,
      atmosphere: exponentialAtmosphere(2.1e-7, 6000, 120000),
      stepS: 0.01,
      maxTimeS: 0.1,
    })
    expect(r.peakTemperature.temperatureK).toBe(1850)
    expect(r.final.temperatureK).toBe(1850)
    expect(r.evaporationOnset!.elapsedS).toBeCloseTo(0.0029973786, 8)
    expect(Math.abs(r.final.thermalResidualJ)).toBeLessThan(1e-10)
  })
  it.each(['evaporation', 'threshold'] as const)(
    'conserves energy with heat transport and a shrinking core under %s',
    (law) => {
      const body = { ...entry, massMg: 110.73 }
      const r = solveThermal(body, { law, surfaceMassFraction: 0.25 })
      const one = solveThermal(body, { law })
      expect(r.peakTemperature.coreTemperatureK).toBeLessThan(r.peakTemperature.temperatureK)
      expect(r.peakTemperature.conductionW).toBeGreaterThan(0)
      expect(r.final.carriedJ).toBeGreaterThan(0)
      expect(Math.abs(r.final.thermalResidualJ / r.final.heatingJ)).toBeLessThan(1e-7)
      expect(r.evaporationOnset!.elapsedS).toBeLessThan(one.evaporationOnset!.elapsedS)
      expect(r.light.peak!.elapsedS).not.toEqual(one.light.peak!.elapsedS)
    },
  )
  it('respects clipping, step limits and grazing exit', () => {
    const short = solveThermal(entry, { maxSteps: 3, thresholdMag: 20 })
    expect(short.termination).toBe('step-limit')
    expect(short.light.fwhmS).toBeNull()
    expect(short.light.intervals[0]).toMatchObject({ clippedStart: true, clippedEnd: true })
    // A shallow 1° pass leaves while still warming. With a 2° entry it
    // spends long enough near the limb to start cooling on the way out.
    function grazing(deg: number) {
      const angle = (deg * Math.PI) / 180
      return solveThermal(
        {
          ...entry,
          velocityEcefKmS: { x: -35.6 * Math.sin(angle), y: 35.6 * Math.cos(angle), z: 0 },
        },
        { stepS: 0.005 },
      )
    }
    const shallow = grazing(1)
    expect(shallow.final.temperatureKS).toBeGreaterThan(0)
    expect(shallow.peakTemperature).toBe(shallow.final)
    const grazer = grazing(2)
    expect(grazer.termination).toBe('exit')
    expect(grazer.final.altitudeM).toBeCloseTo(120000, 5)
    expect(grazer.final.temperatureK).toBeLessThan(grazer.peakTemperature.temperatureK)
    expect(grazer.final.temperatureKS).toBeLessThan(0)
  })
  it('remains stable across the mass range and converges in the tabulated atmosphere', () => {
    for (const massMg of [0.2, 100, 1e6]) {
      const body = { ...entry, massMg }
      const a = solveThermal(body)
      const b = solveThermal(body, { stepS: 0.0005 })
      expect(a.termination).toBe(b.termination)
      expect(Math.abs(a.light.peak!.altitudeM - b.light.peak!.altitudeM)).toBeLessThan(3)
      expect(Math.abs(a.light.peak!.absoluteMag - b.light.peak!.absoluteMag)).toBeLessThan(0.0001)
      expect(a.light.fwhmS).toBeCloseTo(b.light.fwhmS!, 4)
      expect(a.final.heatingJ / b.final.heatingJ).toBeCloseTo(1, 5)
    }
  })
  it('rejects invalid thermal settings and losses before returning invalid states', () => {
    for (const [key, value] of Object.entries(material)) {
      expect(() => solveThermal(entry, { material: { ...material, [key]: -value } })).toThrow(
        RangeError,
      )
      expect(() => solveThermal(entry, { material: { ...material, [key]: NaN } })).toThrow(
        RangeError,
      )
    }
    for (const opts of [
      { initialTemperatureK: 0 },
      { surfaceMassFraction: 1.1 },
      { surfaceMassFraction: 0 },
      { backgroundTemperatureK: -1 },
      { evaporationOnsetKgS: Infinity },
      { thresholdMag: NaN },
      { material: { ...material, emissivity: 1.5 } },
      { material: { ...material, heatTransfer: 1.2 } },
      { material: { ...material, evaporationCoefficient: 2 } },
      { material: { ...material, heatOfAblationJKg: 0 } },
      { law: 'threshold' as const, initialTemperatureK: 3000 },
      { atmosphere: { densityAt: () => -1 } },
    ])
      expect(() => solveThermal(entry, opts)).toThrow(RangeError)
    expect(() => evaporationFlux(material, 0)).toThrow(RangeError)
    expect(() => evaporationFlux({ ...material, heatOfAblationJKg: 1e10 }, 1e4)).toThrow(RangeError)
  })
})
