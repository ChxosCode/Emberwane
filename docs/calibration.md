# Material sensitivity and calibration

Run these studies from the project root. They use the bundled [14 video Geminids](observed-thermal.md) and the same single-temperature [evaporation solver](thermal.md) as the numerical sky. The studies are offline and leave the shower generator, material profiles and application settings unchanged.

```sh
npm run bench:observed
npm run bench:sensitivity
npm run bench:calibration
npm run bench:calibration -- --draws=64
```

The [measured data and reduction](observed-thermal.md) come from Henych et al. (2025), [Supporting Data for “Geminids are initially cracked by atmospheric thermal stress”](https://doi.org/10.5281/zenodo.17868508), CC BY 4.0. The incoming masses were inferred under different assumptions including fragmentation. These experiments ask which aspects of the data an intact body can reproduce **conditional on those estimates**. They cannot determine the actual composition or independently calibrate luminous efficiency.

## Controlled comparisons

The [sensitivity study](../src/simulation/physics/sensitivity.ts) uses only the six `22c13` development meteors. It compares all nine combinations of bulk density 1,400, 2,000 or 2,800 kg/m³ and effective heat of ablation 4, 6 or 8 MJ/kg. Additional controls change shape, heat transfer or luminous efficiency. Each control holds all other terms at their [3D reference settings](thermal.md). The zero point stays at 1,210 W throughout. The study retains the recorded timing anchor even if a trial would fit better after a time shift.

| Development case        | Peak height error (km) | Peak delay (ms) | Peak error (mag) | Width ratio | Light curve RMS (mag) |
| ----------------------- | ---------------------: | --------------: | ---------------: | ----------: | --------------------: |
| Reference               |                  −5.44 |           290.0 |           +0.932 |       1.898 |                 2.675 |
| 1,400 kg/m³             |                  −4.24 |           229.5 |           +0.919 |       1.870 |                 2.259 |
| 2,800 kg/m³             |                  −6.72 |           347.0 |           +0.943 |       1.923 |                 3.075 |
| 4 MJ/kg                 |                  −3.75 |           209.0 |           +0.793 |       1.662 |                 2.449 |
| 1,400 kg/m³ and 8 MJ/kg |                  −5.45 |           291.0 |           +1.006 |       1.970 |                 2.393 |

Columns are medians over events. Errors are model minus observation. A positive magnitude error indicates a fainter prediction. Width is the modeled full width at half maximum divided by the observed width. The 1,400 kg/m³ and 8 MJ/kg case nearly reproduces the reference timing and height, yet its light curve differs. Similar peak positions can come from different thermal assumptions.

The shape control makes this ambiguity exact within the current equations. The area is `A (m / ρ)^(2/3)`. A shape coefficient of 1.6 at 2,000 kg/m³ matches a sphere at about 1,313.67 kg/m³ for every remaining mass. All relevant areas are fixed multiples of this area for the uniform-temperature solver, so both controls predict the same flight to numerical precision. Conductive two-zone experiments can introduce a separate radius dependence. Doubling efficiency doubles emitted energy while leaving the motion unchanged.

## Frozen material profiles

The [calibration study](../src/simulation/physics/calibration.ts) evaluates three predefined [material profiles](materials.md). It makes no optimization or parameter selections. The development night covers 21–430 mg (median 93 mg). The reporting night, eight `22c12` events, covers 5.7–43 mg (median 14 mg). Both nights were examined in earlier work. Treat the reporting comparison as a regression check. Independent validation needs fresh observations, especially below 5.7 mg.

For each observed code the incident state stays fixed. The material sampler uses that code in place of a synthetic arrival ID and draws from realization zero through `draws − 1`. Set `--draws=N` from 1 to 256. The default is 16 for Variable density and Experimental mixture. The constant 3D reference requires only one solve. The output includes profile keys and realized family counts.

1. For each event, take the median of each metric over all its material draws. The **RMS p10–90** column reports the 10th and 90th percentiles of magnitude RMS over those draws, with linear interpolation between neighboring ranks. This describes material variation at a fixed incident state.
2. For each night, take the median of the event summaries with equal weight per meteor. **All-draw RMS mag** also records the square root of the mean of squared magnitude RMS values, first averaging the squares across all draws for one event and then across events. Every draw contributes, including poor fits. **Model J** is total predicted optical energy, with no measured energy residual implied.
3. For development only, omit each event once and recalculate the median of the remaining five event-level magnitude RMS values. **Drop-one RMS mag** is the range of these six medians. It measures sensitivity to individual events at a fixed profile. It provides neither an independent test nor a confidence interval.

| Night       | Profile              | Peak delay (ms) | Width ratio | Light curve RMS (mag) | Lag RMS (m) | Joint coverage |
| ----------- | -------------------- | --------------: | ----------: | --------------------: | ----------: | -------------- |
| Development | 3D reference         |           290.0 |       1.898 |                 2.675 |       318.9 | Complete       |
| Development | Variable density     |           286.8 |       1.894 |                 2.691 |       315.7 | Complete       |
| Development | Experimental mixture |           249.2 |       1.889 |                 2.642 |       307.9 | Complete       |
| Reporting   | 3D reference         |           174.9 |       2.802 |                 2.106 |       306.0 | Complete       |
| Reporting   | Variable density     |           169.7 |       2.802 |                 2.073 |       305.3 | Complete       |
| Reporting   | Experimental mixture |           145.3 |       2.794 |                 1.979 |           — | Incomplete     |

The table uses version 1 profiles and default draw counts. The modest changes in peak delay leave substantial width discrepancies. The experimental mixture changes both mean density and spread. Only Variable density isolates the effect of a spread around the existing population mean.

## Missing data

The [comparison](../src/simulation/physics/observed.ts) counts all recorded light values and all positions except the alignment anchor. It never extrapolates. A missing sample or zero predicted flux at a measured light time prevents scoring that channel. One incomplete draw withholds the corresponding aggregate, marks the joint comparison incomplete and leaves the other complete channel available for diagnostics. An interrupted integration, missing alignment anchor or entirely dark model stops the study.

In the default mixture run, event `22c12277` covers 830 of 832 repeated positions. The reporting night covers 4,574 of 4,576 positions, so its lag RMS is withheld. Although all 4,240 repeated light frames are covered, that row is ineligible for a joint fit. These counts include repeated evaluations of the same observations. More draws improve sampling of material variability without adding independent meteors.

Run `npm test -- src/simulation/physics/observed.test.ts src/simulation/physics/calibration.test.ts` to check coverage, reference agreement, shape and efficiency controls, repeated realizations and the night split.
