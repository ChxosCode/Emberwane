# Thermal entry and light production

Milestone 3B solves one intact meteoroid from its inbound 120 km crossing. The [classical 3A solver](entry.md) remains separately callable. [Interactive inspection](inspection.md) can render the selected numerical solution. The [surrounding sky](numerical-sky.md) supports all three flight models with the same [2D observer model](sightings.md). All three approaches can use the same arrival ID, time, mass, position and velocity.

## Try a thermal solution

Run `npm run bench:thermal` from the project root. The following TypeScript example uses the same Chicago particle.

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'
import { solveThermal, referenceMaterial } from './src/simulation/physics'
import { camoPhotometry } from './src/simulation/photometry'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const [entry] = createArrivals(837294).between(t, t + 1, entryRegion(site, 150))
if (entry) {
  const baseline = solveThermal(entry)
  const comparison = solveThermal(entry, {
    material: { ...referenceMaterial, bulkDensityKgM3: 2800 },
    photometry: camoPhotometry,
    thresholdMag: 4,
  })
  for (const r of [baseline, comparison]) {
    console.log(r.entryId, r.termination, r.light.peak, r.light.intervals)
    console.log(r.final.thermalResidualJ, r.final.usedExtrapolation)
  }
}
```

[solveThermal](../src/simulation/physics/thermalSolver.ts) uses the same SI units, three-dimensional Earth-fixed path, air-relative velocity and independently configurable stopping limits as 3A. It retains the UTC crossing separately. All other times are elapsed seconds. Passing `onSample` gives one immutable record per accepted state, including both endpoints. A callback can collect a complete time series for offline studies. Without a callback the solver still retains compact optical points for the duration of the solve to locate crossings and energy percentiles. Memory scales with the number of accepted steps. This reference computation is outside the render loop.

## Reference case and options

The defaults follow the simplified faint-meteor equations in [Vida, Brown and Campbell-Brown (2018), §2.1](https://arxiv.org/pdf/1807.03213#page=2). We start at 120 km, use [standard density](atmosphere.md), hold the direction fixed and omit gravity during the pass. The adopted **6 MJ/kg** is an illustrative rounding of Λ/(2Γσ) for their carbonaceous example with σ = 0.042 s²/km² ([eq. 12](https://arxiv.org/pdf/1807.03213#page=6)). This choice has no Geminid-specific fit. At the same Λ and Γ the classical 3A reference σ = 0.01 s²/km² corresponds to **25 MJ/kg**.

| Option                   | Default             | Meaning                                                                                   |
| ------------------------ | ------------------- | ----------------------------------------------------------------------------------------- |
| `material`               | `referenceMaterial` | Single effective species, described below                                                 |
| `law`                    | `'evaporation'`     | Continuous temperature-dependent removal. Use `'threshold'` for an energy-limited control |
| `initialTemperatureK`    | 280 K               | Uniform entry temperature                                                                 |
| `backgroundTemperatureK` | 280 K               | Constant effective background for radiative exchange                                      |
| `surfaceMassFraction`    | 1                   | Uniform temperature. A value such as 0.25 enables an experimental outer shell and core    |
| `atmosphere`             | `standard1976`      | Local density as a function of geometric altitude                                         |
| `photometry`             | `gmnPhotometry`     | 0.7% of full mechanical loss with a 1,210 W zero point                                    |
| `thresholdMag`           | +6.5                | Reference absolute magnitude at 100 km for reporting intervals                            |
| `evaporationOnsetKgS`    | 10⁻⁹ kg/s           | Diagnostic mass-loss threshold of 1 µg/s                                                  |
| `stepS`                  | 0.001 s             | Maximum nominal RK4 interval, reduced when needed                                         |

The [material](../src/simulation/physics/thermal.ts) has a bulk density of 2,000 kg/m³, spherical shape, drag coefficient Γ = 1, heat transfer Λ = 0.5, specific heat c = 1,000 J/(kg K) and emissivity ε = 0.9. The reference pressure is 101,325 Pa at 1,850 K. Use 36 atomic mass units per evaporating molecule and evaporation coefficient ψ = 0.5. Conductivity of 1 W/(m K) is a sensitivity assumption consistent with the value in [Henych et al., §3](https://arxiv.org/pdf/2512.14516#page=5). The uniform model is independent of conductivity.

## Energy balance and mass loss

The projected area S controls momentum transfer and heating. The effective radiating and evaporating areas are separate multiples of S with default ratios 4 and 1 respectively. The latter follows the area convention of Vida et al. Let R be the positive mass removal rate, Q the specific removal energy, T the surface or uniform temperature, and Tᵦ the radiative background.

```text
Heating                 H = Λ S ρ v³ / 2
Net outward radiation   B = ε σ_SB S_rad (T⁴ − Tᵦ⁴)
Drag force              F = Γ S ρ v²
Mass derivative         dm/dt = −R
Uniform temperature     m c dT/dt = H − B − Q R
Kinetic power lost      D = F v + R v² / 2
```

Heat transfer is constrained to H ≤ Fv. Negative B allows inward heat transfer. The thermal solver uses the shared drag calculation and supplies its own R. Applying the classical mass loss in parallel would spend the heating budget twice.

**Evaporation.** Use a Clausius–Clapeyron pressure and Knudsen–Langmuir evaporation flux in the free molecular approximation. The return vapor pressure is zero. For molecular mass μ in kg, Boltzmann constant k and reference temperature and pressure T₀ and P₀,

```text
ln P_sat = ln P₀ + (Q μ / k) (1/T₀ − 1/T)
R = S_evap ψ P_sat sqrt(μ / (2π k T))
```

Evaluate the combined flux in log space. Negligibly small rates may underflow to zero. An unrepresentable rate raises an error. The reference temperature fixes the pressure scale, so evaporation can begin below it.

**Threshold.** Heat without evaporation until T reaches T₀. Split the step there, hold T at T₀ and use positive remaining heating power for material removal. When cooling dominates, removal ceases and temperature can fall again. With zero emissivity, a uniform body starting at T₀, and Q = 25 MJ/kg, this reproduces the classical 3A reference. The threshold model ignores vapor pressure parameters.

### Surface and core sensitivity

For a specified shell mass fraction f below one, the effective shell and core temperatures are T and T꜀. The core radius is the equivalent sphere radius r times (1 − f)^(1/3). Use a conductive path of r/2 across the interface and conductivity κ. This two-region experiment gives a sensitivity estimate. A resolved radial diffusion model would require additional material data and a moving boundary.

```text
Conductance             G = 8π κ r (1 − f)^(2/3)
Shell     f m c dT/dt    = H − B − G(T − T꜀) − [Q + (1 − f)c(T − T꜀)] R
Core    (1−f)m c dT꜀/dt = G(T − T꜀)
```

The term in brackets includes warming replacement material entering the shell as the core shrinks. It also gives the cost per kilogram on the boiling plateau. Conduction redistributes internal energy. `temperatureK` always gives the evaporating region's temperature. Neither temperature estimates the luminous gas temperature or determines display color.

### Two accounting checks

1. The heat delivered to the body equals integrated net radiation, Q times lost mass, the remaining body's change in sensible heat relative to entry temperature, and sensible heat carried away by departing mass. `carriedJ` integrates c(T − T_initial)R. `thermalResidualJ` reports the signed imbalance in joules.
2. `opticalW` is τD. The [photometric convention](photometry.md) specifies both the efficiency law and zero point. Evaluate τ at the instantaneous mass and speed at each RK4 stage. Weight the four efficiencies by their mechanical powers and RK4 weights, then apply that mean to the step's actual drop in kinetic energy. This gives the fixed-efficiency identity E_light = τ ΔE_kinetic up to rounding. The optical calculation spends no additional body heat. The full kinetic-loss approximation can produce light from drag before significant evaporation. Its interpretation requires atmospheric interaction, particularly for already hot bodies in vacuum.

## Integration and milestones

The [stepper](../src/simulation/physics/thermalStep.ts) advances distance, speed, mass and temperature together. A trial is retried with half the interval if any stage changes speed or mass by more than 5%, or either temperature by more than 5% or 40 K. A separate stiffness check limits the product of the interval and the estimated thermal relaxation rate to 0.8. It accounts for the temperature derivative of radiation and vapor flux, exchange between regions and replacement of lost shell material. This matters when the net heating approaches zero but evaporation is very sensitive to temperature. The safeguards complement step-halving verification.

The [shared propagation loop](../src/simulation/physics/propagate.ts) locates terminal and threshold events by bisection. Trial steps cannot contribute to a callback or cumulative budget. Check `termination` for an interrupted calculation (`'step-limit'` or `'time-limit'`). On a clipped trajectory the results cover only the integrated portion.

- `heatingOnset` marks the start of a positive surface temperature derivative. `evaporationOnset` is the first crossing of the configured removal rate, interpolated between accepted samples or at a boiling jump. Both can be null.
- `peakTemperature`, `peakMassLoss` and `peakDissipation` retain the earliest largest accepted samples. They have step-scale timing precision.
- `light` supplies a refined optical maximum, reference intervals, width at half maximum, integrated optical energy and times bounding the central 90% of that energy. Null and clipped results are explained in [photometry](photometry.md). These are intrinsic diagnostics independent of a camera, local horizon, display gain and human perception.

## Reproduction

- `npm test -- src/simulation/physics src/simulation/photometry` checks analytical heating and cooling, equilibrium, the classical limit, conservation, different optical laws, dark and clipped cases, grazing exits and convergence.
- `python3 docs/reference-thermal.py` independently solves a vertical entry with speed lost as the independent variable. See [checkpoints and method](reference-thermal.md).
- `npm run bench:observed` compares equivalent inputs with [measured light curves and lag for 14 Geminids](observed-thermal.md). Results depend strongly on Q. These intact-body solutions still produce overly broad pulses.
- `npm run bench:thermal` compares the Chicago reference event, seven masses across three densities, and all 38 local arrivals in the first two minutes. Times below are seconds from 08:01:26.533 UTC on 14 December 2026. Only the final row uses CAMO's 840 W zero point. This 110.73 mg particle begins outside the CAMO fitted mass range.

| Model                     | Peak height (km) | Peak (s) | Absolute magnitude | Optical energy (J) | Half-power width (ms) |
| ------------------------- | ---------------: | -------: | -----------------: | -----------------: | --------------------: |
| 2C empirical              |           87.831 |    0.929 |             +0.155 |              120.6 |                 111.2 |
| 3A with 0.7%              |           72.400 |    1.386 |             +0.252 |              480.7 |                 454.8 |
| 3B at 25 MJ/kg            |           72.205 |    1.392 |             +0.184 |              480.7 |                 452.8 |
| 3B threshold              |           79.468 |    1.174 |             −0.240 |              480.7 |                 363.0 |
| 3B evaporation            |           79.324 |    1.178 |             −0.219 |              480.7 |                 348.5 |
| 3B evaporation, 25% shell |           78.870 |    1.192 |             −0.051 |              480.7 |                 365.3 |
| 3B evaporation, CAMO      |           78.333 |    1.208 |             +0.243 |              226.2 |                 362.3 |

For the reference evaporation run, the +6.5 absolute magnitude interval starts at 0.580 s and ends at 1.422 s. The mass-loss threshold is reached at 0.810 s. Heating delivers 848.36 J. The modeled body radiates a net 11.27 J, spends 664.40 J on ablation and loses 172.69 J in sensible heat carried by removed mass. Across all 38 cases, the median peak magnitude difference from 2C is only +0.015 mag while the median ratio of half-power widths is 4.23. This comparison is between two simulations.

The optional `npm run bench:thermal -- --global` repeats the first global second at 1 and 0.5 ms. All 743 arrivals agreed on termination in the reference run, with 741 mass cutoffs and two exits. The maximum peak magnitude difference was below 0.000006 mag, terminal altitude difference below 0.00023 m and relative optical energy difference below 10⁻¹⁰. These are numerical comparisons for the given settings. Observational errors are much larger.
