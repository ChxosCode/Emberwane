# Measured Geminid light and motion

`npm run bench:observed` compares the classical 3A and thermal 3B reference solutions with **all 14 faint video Geminids** from the Henych et al. study. The [benchmark](../src/simulation/physics/observed.bench.ts) and [regression tests](../src/simulation/physics/observed.test.ts) read a local [observation fixture](../src/simulation/physics/observed-data.ts) independently of the browser, camera and atmospheric optics. Both runs use the same 120 km incident state, 2,000 kg/m³ bulk density, [standard density profile](atmosphere.md) and fixed GMN comparison convention of 0.7% efficiency with 1,210 W at absolute magnitude zero.

## Results

The six `22c13` cases serve as development examples. The other eight (`22c12`) are held apart for reporting, with no parameter adjustment on either group. The split is by observing night and the mass ranges differ. Here 3A uses its reference effective ablation coefficient and 3B uses single-temperature evaporation with the [reference material](thermal.md) at 6 MJ/kg. A third case runs 3B at 25 MJ/kg, the effective removal cost Q implied by 3A for the same heat transfer and drag coefficients. All take 1 ms nominal steps. The numbers below are medians of per-event metrics.

| Group       | Model        | Peak Δmag | Peak Δkm | Peak delay (ms) | Width ratio | Magnitude RMS | Lag RMS (m) |
| ----------- | ------------ | --------: | -------: | --------------: | ----------: | ------------: | ----------: |
| Development | 3A           |     +1.39 |   −12.02 |           598.5 |        2.48 |          1.97 |       319.9 |
| Development | 3B matched Q |     +1.33 |   −12.25 |           606.5 |        2.46 |          3.06 |       320.7 |
| Development | 3B           |     +0.93 |    −5.44 |           290.0 |        1.90 |          2.67 |       318.9 |
| Held out    | 3A           |     +1.53 |   −11.19 |           448.9 |        3.64 |          1.65 |       309.9 |
| Held out    | 3B matched Q |     +1.46 |   −11.44 |           458.2 |        3.62 |          2.54 |       311.3 |
| Held out    | 3B           |     +1.07 |    −4.81 |           174.9 |        2.80 |          2.11 |       306.0 |

In all eight held-out cases, 3B still peaks later, lower and fainter than the observed video meteor. Its peak estimates are closer on the group medians, but the median error over the entire recorded light curve **increases**. With Q matched to 3A the improvement in peak time and altitude disappears. The assumed material drives much of the difference here. Changing Q in the evaporation model changes both vapor pressure and energy consumption. A better match at maximum light alone cannot establish the right timing or shape. Lag errors persist. These observations include erosion and break-up, and the authors report particularly important grain loss in faint events ([§4.2 and Fig. 5](https://arxiv.org/pdf/2512.14516#page=5)). Intact-body physics, the assumed material, geometry, instrumental response and the inferred masses all contribute uncertainty.

## How to read the comparison

1. [Table 1](https://arxiv.org/pdf/2512.14516#page=6) supplies rounded initial masses (5.7–430 mg), entry speeds and slopes. Masses come from the authors' physical fits, which include fragmentation and use a different efficiency function. The comparisons are conditional on those estimates. They cannot independently validate the luminous efficiency or determine the actual material.
2. [Entry construction](../src/simulation/physics/observed.ts) uses a synthetic equatorial chord. Assume the listed slope applies at the first measured height and propagate that direction back to the 120 km shell using the constant perpendicular distance to Earth's center. Treat the published heights above ground as heights above the reference ellipsoid. Use the reported speed directly as the incoming air-relative speed. Absolute time, winds and site topography are unavailable in this reduction.
3. The first measured trajectory height fixes the modeled clock and distance origin by interpolation. All light and motion samples use this one alignment. A negative relative time indicates an optical frame before the first dynamic measurement. The peaks are free to differ in time.
4. Peak offsets are model minus observation. Positive magnitude error means fainter. Compare each full model's brightest accepted sample with the brightest observed frame across stations. Interpolate the measured trajectory to that frame time for the observed peak height. The camera might miss a maximum between frames or outside its coverage.
5. Width ratio divides the modeled full width at half maximum by the observed width. For the observation, use the station containing the brightest frame and linearly interpolate the two half-power crossings adjacent to that peak. Frame cadence and flares limit precision. For the model use the [optical light curve analysis](photometry.md). A ratio above one means a broader pulse.
6. Magnitude RMS is root mean square error over observed light times, linearly interpolating model **power** before converting to magnitude. Lag RMS measures the discrepancy in along-track distance at the recorded trajectory times, excluding the shared anchor. Subtracting each distance from the same constant-speed extrapolation changes only the sign of that residual. Each recorded frame gets equal weight within its event. A channel must cover every measured frame with a finite prediction to receive an RMS score. All three reference cases cover all 758 light measurements and all 802 non-anchor positions.

The [material calibration study](calibration.md) repeats this comparison under the three 3E material profiles. It lists coverage for both channels, including measurements lost when the modeled body stops early.

## Attribution and reproduction

Tomáš Henych, Jiří Borovička, David Čapek, Vlastimil Vojáček, Pavel Spurný, Pavel Koten and Lukáš Shrbený (2025), [Supporting Data for “Geminids are initially cracked by atmospheric thermal stress”, version 1](https://doi.org/10.5281/zenodo.17868508), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The same license applies to the adapted observation series. The [importer](import-observations.py) selects the `22c` video subset, combines stations in time order, changes units and origins, derives widths and adds Table 1 input parameters. It retains times and 100 km absolute magnitudes from `.lc` files and times, lengths and heights from `.inp` files. The smoothed trajectory columns in the light files are excluded.

Rebuild the fixture from the repository root with Python 3.8+ using either a local copy of the [source ZIP](https://zenodo.org/records/17868508/files/geminids.zip) or the automatic download. The importer checks the archive's SHA-256 digest before reading the data in memory. The ordinary app, tests and benchmark need no network access.

```sh
python3 docs/import-observations.py /path/to/geminids.zip
# Or download the pinned archive
python3 docs/import-observations.py
npm test -- src/simulation/physics/observed.test.ts
npm run bench:observed
```
