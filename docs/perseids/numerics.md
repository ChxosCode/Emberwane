# Perseid numerical verification

**The 1 ms nominal interval passed all 1,080 single-body configurations.** This checks the numerical solution of the [Classical](../entry.md) and [Thermal](../thermal.md) equations. Real meteor brightness, material density and fragmentation require separate evidence. The [Empirical comparison](flight-validation.md) remains independent.

## Reproduce

Run the following from the repository root. The [focused regressions](../../src/simulation/physics/perseidNumerics.test.ts) are included in `npm run check:perseids`. The separate [full sweep](../../src/simulation/physics/perseidNumerics.bench.ts) exercises many long grazing trajectories and can take several minutes. Both run offline.

```sh
npm run check:perseids
npm run bench:perseids:numerics
```

The sweep takes the Cartesian product of these inputs, with [standard atmosphere](../atmosphere.md), 120 km equatorial starting position and fixed GMN photometry. Speeds are relative to rotating air. The outer pair conservatively brackets the seasonal geocentric speed range after gravity and rotation.

| Input                               | Values                                                               |
| ----------------------------------- | -------------------------------------------------------------------- |
| Model                               | Classical, uniform Thermal, Thermal with a 25% surface mass fraction |
| Initial mass, mg                    | 0.022, 0.2, 1, 65, 1,000, 1,000,000                                  |
| Entry speed, km/s                   | 55.9, 60, 63.7                                                       |
| Angle below the horizontal, degrees | 2, 5, 15, 50, 90                                                     |
| Bulk density, kg/m³                 | 2,000, 365, 100, 8,000                                               |

Every configuration runs at nominal intervals of 1, 0.5 and 0.25 ms, for 3,240 integrations. The steppers can further subdivide intervals near rapid changes. The [verification harness](../../src/simulation/physics/perseidNumerics.ts) compares each finer solution with the 1 ms solution, including interpolated peak location and time.

## Convergence

Each figure is the maximum absolute change across the relevant comparisons. The energy column gives the absolute relative difference from the refined optical energy. Different cases can set each maximum.

| Model              | Peak height (m) | Peak time (ms) | Peak magnitude | Optical energy fraction |
| ------------------ | --------------: | -------------: | -------------: | ----------------------: |
| Acceptance limit   |              50 |              1 |           0.01 |                   0.001 |
| Classical          |          16.081 |        0.61944 |     0.00007745 |            7.65 × 10⁻¹¹ |
| Thermal            |           8.590 |        0.14434 |     0.00002250 |            3.03 × 10⁻¹⁰ |
| Thermal, two zones |           1.549 |        0.11717 |     0.00000316 |            3.75 × 10⁻¹⁰ |

All cases retained their physical termination reason, count of intervals at or brighter than absolute magnitude +6.5, and start/end clipping flags. None reached a time or step budget. All accepted states maintained positive, nonincreasing mass and speed. At 1 ms the largest discrepancy between trapezoidally integrated dissipation and kinetic loss was 6.86 × 10⁻⁶ of that loss. The largest final thermal balance residual was 8.59 × 10⁻⁹ of received heat. The constant 0.7% optical efficiency is checked against kinetic loss separately.

The two-zone case required up to 601,890 accepted steps at 1 ms because of thermal stiffness. It is a diagnostic option. The whole-sky path uses one temperature. Tests also compare every compact trajectory knot with the corresponding inspector values, then sample both paths out of time order on seeded entries above and below 0.2 mg.

## Termination sensitivity

The Classical model obeys ln(m/m₀) = σ(v² − v₀²)/2 at constant σ, in SI units. The largest 1 ms absolute residual in this identity was 3.81 × 10⁻⁷. Setting m and v to the two numerical cutoffs gives the initial mass where the stops coincide. Vertical trials just 0.01% below and above each prediction terminated at the mass and speed cutoffs respectively, at all three intervals.

| Speed, km/s | Initial mass at transition, mg |
| ----------: | -----------------------------: |
|        55.9 |                         5.9138 |
|          60 |                        63.6398 |
|        63.7 |                       627.4660 |

For 0.01, 0.022, 65 and 1,000,000 mg at 60 km/s, 50° and 2,000 kg/m³, lower the active mass cutoff from 10⁻¹² to 10⁻¹³ kg or speed cutoff from 2,500 to 2,000 m/s. The Classical and uniform Thermal optical peaks remained identical. The latest endpoint moved by 23.66 ms. The largest relative optical energy change was 0.00784% for the 0.01 mg Thermal trial.

Additional regressions exercise near-tangent exits at 0.01° and 0.05°, the 0.01 mg trial at 75 km/s and 100 kg/m³, clipped bright starts and magnitude thresholds 0.0001 mag on either side of a faint peak. The smallest trial mass is below the PER population limit. It does not change the arrival distribution.

## Independent vertical checkpoints

Use a vertical 0.022 mg entry at 60 km/s with density 2,000 kg/m³ and the [exponential reference atmosphere](../reference-thermal.md) to isolate the integration equations from the standard atmosphere interpolation. Both solutions reach 10⁻¹² kg while still fast. Neither reaches +6.5.

```sh
python3 -B docs/reference-entry.py --perseids
python3 -B docs/reference-thermal.py --perseids
```

| Model     | Peak time (ms) | Peak height (km) | Peak W | Cutoff time (ms) | Cutoff speed (km/s) |
| --------- | -------------: | ---------------: | -----: | ---------------: | ------------------: |
| Classical |        439.171 |           93.807 |  1.158 |          587.294 |              40.003 |
| Thermal   |        319.650 |          100.862 |  1.577 |          429.318 |              55.585 |

The [Classical reference](../reference-entry.py) integrates atmospheric column analytically as a series in log speed ratio, brackets the zero of the optical power derivative and computes time by Simpson quadrature. The [Thermal reference](../reference-thermal.py) integrates in speed lost using extrapolated midpoint steps of 1 and 0.5 m/s. The [offline Python test](../../tools/perseids/test_numerics.py) verifies the [shared checkpoints](numerical-reference.json) within 10⁻⁹ relative tolerance. Vitest checks both 1 ms solutions against those values, including peak heights within 0.2 m and times within 5 μs. Omitting `--perseids` retains the original Geminid fixtures.
